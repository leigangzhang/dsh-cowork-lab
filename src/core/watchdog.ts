/**
 * 看门狗：每个 tick 和进程启动时，比较期望状态（assignment、任务）与观察状态（session/list），
 * 只产生信号，不直接改业务状态。不重启宿主、不中止运行中的回合、不强制归档会话。纯函数；
 * 规则以 tests/rules/watchdog.test.ts 为准（P2）。
 *
 * 处置阶梯（由调用方按 finding.action 执行）：
 * 1. status_query：向主题 steer 一条状态询问，要求它调用 cowork_task_report；
 * 2. mark_suspect：询问后仍无响应，任务标为 suspect，经消息总线以 high 优先级上报 master；
 * 3. reclaim：会话丢失，调度器回收租约；幂等任务回到 ready，非幂等任务交规划器。
 * 另有 alert（写一条收件箱告警，kind alert）和 resend_policies（向会话补发变更的 policies）。
 * dry-run（P2 默认先开）由调用方实现：只写 watchdog.signal 事件，不执行 action。
 *
 * 一、候选：assignments 里 state 为 dispatched 或 running 的，按输入顺序逐个评估。
 *    任务找不到，或任务状态为 done / cancelled 的跳过。session = sessions 里 sessionId 相同的一行。
 *    下文「已处理」= finding.key 在 input.handledKeys 里（告警的收件箱条目未关闭、或已补发过 policies）。
 *    elapsed(t) = now − t（分钟）；时限比较都是「≥ 时限」即触发。
 *
 * 二、每个 assignment 按顺序检查，命中即停（第 4 步之后的 overrun、policies_behind 可以同时出现）：
 *  1. lost_session → reclaim：sessionId 为 null，或 sessions 里没有这一行，或该行 archived。
 *     key = `lost_session:<assignmentId>`。任务是 blocked / suspect 也照样产生。
 *  2. 审批挂起：session.pendingApprovalSince 不为 null 时，本 assignment 不再做第 3 步之后的任何检查
 *     （审批期间不注入、时限暂停）。若 elapsed(pendingApprovalSince) ≥ APPROVAL_ALERT_AFTER_MINUTES
 *     且未处理 → approval_pending / alert，key = `approval_pending:<assignmentId>`。
 *     收件箱条目带会话直达入口，不代答。
 *  3. 任务状态为 blocked（定时器暂停租约计时）、reported、in_review、merge_ready（主题已交付，
 *     评审方的问题由对账处理）时，不再检查。
 *  4. 时限信号（取第一个成立的）：
 *     a. stale_dispatch：state = dispatched，会话不在跑，elapsed(dispatchedAt ?? reservedAt) ≥ dispatchToStartMinutes。
 *     b. silent_idle：state = running，会话不在跑，lastEventAt 不为 null，lastProgressAt 为 null 或早于
 *        lastEventAt（空闲后没有上报），elapsed(lastEventAt) ≥ reportGraceMinutes。
 *     c. stalled：state = running，会话在跑，elapsed(lastProgressAt ?? startedAt ?? dispatchedAt ?? reservedAt)
 *        ≥ heartbeatMinutes。
 *     成立时按阶梯（key = `<信号>:<assignmentId>`）：
 *       - 任务已是 suspect：不产生（已上报，等 master 或用户处置）；
 *       - openQueries 里有本 assignment 的询问：elapsed(询问时间) ≥ reportGraceMinutes → mark_suspect；否则不产生；
 *       - 没有询问：本会话最近 60 分钟内（at > now − 60 分钟）的注入 ≥ INJECTIONS_PER_HOUR 次 → mark_suspect
 *         （限频，不再注入）；否则最近一次注入在 INJECTION_COOLDOWN_MINUTES 分钟内（at > now − 冷却）→ 不产生；
 *         否则 → status_query。
 *     第 4 步有信号成立（无论是否产生 finding）时，本 assignment 不再做第 5、6 步。
 *  5. overrun → alert：state = running，startedAt 不为 null，elapsed(startedAt) ≥ startToDoneMinutes，
 *     未处理。key = `overrun:<assignmentId>`。
 *  6. policies_behind → resend_policies：任务所在计划的 policiesRev > 任务契约的 policiesRev，未处理，
 *     且注入不受限（同第 4 步：60 分钟内 < INJECTIONS_PER_HOUR 次，且不在冷却内）。
 *     key = `policies_behind:<assignmentId>@<计划 policiesRev>`。计划找不到时跳过。
 *
 * 三、finding 字段：kind、key、assignmentId、taskId、sessionId（assignment 的，可为 null）、action、evidence。
 *    evidence 是给人看的一句话，用例不比对。孤儿评审（orphan_reviewer）不在这里判断，由对账按评审记录处理。
 */
import type { Assignment, AssignmentId, IsoTime, Plan, SessionId, Task, TaskId, WatchdogSignalKind } from '../protocol/index.ts'
import type { ObservedSession } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'

/** 审批挂起多久后进收件箱（分钟）。 */
export const APPROVAL_ALERT_AFTER_MINUTES = 2
/** 两次注入同一会话的最小间隔（分钟）。 */
export const INJECTION_COOLDOWN_MINUTES = 10
/** 同一会话每 60 分钟最多注入次数；超过就不再注入，直接上报。 */
export const INJECTIONS_PER_HOUR = 3

export interface WatchdogQuery {
  readonly assignmentId: AssignmentId
  readonly at: IsoTime
}

export interface WatchdogInjection {
  readonly sessionId: SessionId
  readonly at: IsoTime
}

export interface WatchdogInput {
  readonly now: IsoTime
  readonly plans: readonly Plan[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
  readonly sessions: readonly ObservedSession[]
  /** 已经发过状态询问、还没回应的 assignment（主题上报后由调用方移除）。 */
  readonly openQueries: readonly WatchdogQuery[]
  /** 最近对主题会话的注入（状态询问、补发 policies），用于冷却与限频。 */
  readonly injections: readonly WatchdogInjection[]
  /** 已处理的 finding key：告警条目未关闭，或已补发过的 policies 版本。 */
  readonly handledKeys: readonly string[]
}

export type WatchdogAction = 'status_query' | 'mark_suspect' | 'reclaim' | 'resend_policies' | 'alert'

export interface WatchdogFinding {
  readonly kind: WatchdogSignalKind
  /** 去重键，见文件头。 */
  readonly key: string
  readonly assignmentId: AssignmentId
  readonly taskId: TaskId
  readonly sessionId: SessionId | null
  /** 下一步处置。 */
  readonly action: WatchdogAction
  readonly evidence: string
}

export function evaluateLeases(_input: WatchdogInput): readonly WatchdogFinding[] {
  throw new NotImplementedError('evaluateLeases')
}
