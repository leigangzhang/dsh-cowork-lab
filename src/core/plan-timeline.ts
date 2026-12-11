/**
 * 计划时间线（P8，协议 1.7.0，模块 plan-timeline）：甘特的区间、截止与轮换刻度，运行总览的 token 时间线与按主题时间线；
 * 以及会话观测事件 session.observed 和改截止时间的命令。规则以 tests/rules/plan-timeline.test.ts 为准。
 *
 * 一、会话观测（session.observed）
 *  - latestSessionObservations(events)：type 为 session.observed 的事件按 seq，每个 sessionId 留最后一条的载荷 → Map。
 *  - sessionObservedPayloads(latest, sessions)：sessions 里未 archived 的，按输入顺序；latest 里没有这个会话、或 running、
 *    pendingApprovalSince 与 latest 那条不同的，给出 { sessionId, running, pendingApprovalSince, lastEventAt }。
 *    lastEventAt 变化本身不算变化。
 *  - createSessionObserver({ projectId, ports }).observe()：宿主在每个看门狗 tick 调一次（和 reconcile 并列，不改对账）。
 *    sessions = ports.sessions.listSessions()，events = ports.events.read()；payloads 非空时一次 append 这些 session.observed
 *    （actor 'watchdog'，at = clock.now()，按 payloads 顺序）并逐条推送；返回写入的条数。
 *
 * 二、planTimeline({ now, plan, features, tasks, assignments, events, window })：只看本计划的 features、tasks，和 taskId
 *  属于这些任务的 assignments。下面「a 的窗口」= [a.dispatchedAt, a.releasedAt)，releasedAt 为 null 时右端开放；
 *  dispatchedAt 为 null 的 assignment 不参与。事件都按 seq 顺序扫，时间比较用 Date.parse。
 *  - deadline = plan.deadline ?? null；tokenBudget = plan.budgets.tokens；planId = plan.planId；at = now。
 *  - blocked：每个任务扫 task.status_changed：to = blocked 时开一段（from = 事件 at，topicId = 该任务最后一条 assignment 的
 *    topicId，没有为 null）；之后第一条 from = blocked 的事件收尾（to = 事件 at）；扫完还开着的 to = null。
 *  - awaiting_approval：每个 assignment a（sessionId 非 null），看 sessionId 相同、at 在 a 的窗口内的 session.observed：
 *    pendingApprovalSince 由 null 变非 null 时开一段（from = max(pendingApprovalSince, a.dispatchedAt)）；变回 null 时
 *    收尾（to = 事件 at）。窗口结束时还开着：a 已释放 → to = releasedAt，否则 to = null。taskId = a.taskId，topicId = a.topicId。
 *  - idle_unreported：同一个 a，在窗口内按 seq 合并扫两种事件：session.observed（同 sessionId）与 assignment.progress
 *    （assignmentId = a）。observed.running = false 且没有开着的段时开一段（from = 事件 at）；observed.running = true 或
 *    assignment.progress 收尾（to = 事件 at）。窗口结束处理同上。
 *  - spans 排序：from 升序，再 taskId 升序，再 TIMELINE_SPAN_KINDS 顺序。
 *  - rotations：assignment.dispatched 里 route = rotate、assignmentId 属于本计划的 → { at: 事件 at, taskId, topicId, sessionId }，按 seq。
 *  - token 桶：bucketMinutes = window.bucketMinutes ?? 5；to = window.to ?? now；from = window.from ?? 本计划 assignments 最早的
 *    dispatchedAt，没有则 now − 60 分钟。桶 k 覆盖 [from + k·b, from + (k+1)·b)，k 从 0 起直到桶起点 ≥ to（to ≤ from 时没有桶）。
 *    每个 assignment 的读数序列：assignment.dispatched 的 sessionTokens（非 null 时）、之后每条 assignment.progress 的
 *    sessionTokens（非 null 时），按 seq。相邻两次读数的增量 max(0, 后 − 前) 记到后一次读数事件的 at 所在的桶；
 *    落在 [from, to) 之外的丢弃。第一次读数本身不计。
 *  - lanes：按 features 顺序取非 null 的 topicId（去重）。每个主题：
 *    1. 本主题（a.topicId）的每个 a，按 reservedAt 升序：从 dispatchedAt 起是 running；窗口内同 sessionId 的 session.observed
 *       每当 running 与当前段不同就收尾当前段并开新段（running → 'running'，false → 'idle'）；窗口结束时收尾（同上）。
 *    2. 加上 spans 里 topicId 等于本主题的 blocked 与 awaiting_approval 段（kind 照搬）。
 *    segments 按 from 升序，再按 LANE_SEGMENT_KINDS 顺序。
 *
 * 三、createDeadlineCommand({ projectId, ports, store }).setDeadline(planId, deadline) = POST /plans/:planId/deadline：
 *  - 计划不存在 → 抛 PlanCommandError('unknown_plan')；计划 done / cancelled → { ok: false, rev: plan.rev }；
 *    deadline 非 null 且 Date.parse 为 NaN → { ok: false, rev: plan.rev }；
 *  - deadline 规范化为 new Date(deadline).toISOString()；与 plan.deadline ?? null 相同 → { ok: true, rev: plan.rev }，不写事件；
 *  - 否则 append plan.deadline_changed { planId, rev: rev + 1, deadline }（actor 'user'，at = now）并推送 → { ok: true, rev: rev + 1 }。
 *
 * 四、导入：plan-store 的 importPlan（规划器提交也经它建计划）在 draft.deadline 非 null 时给 Plan 带上规范化的 deadline，
 *  否则不带这个字段（见 plan-store.ts 第 2 步）。
 */
import type {
  Assignment,
  DomainEvent,
  Feature,
  IsoTime,
  Plan,
  PlanId,
  PlanTimeline,
  ProjectId,
  SessionId,
  Task,
} from '../protocol/index.ts'
import type { EventPayloads } from '../protocol/index.ts'
import type { ObservedSession, Ports } from '../ports/index.ts'
import type { PlanStore } from './plan-store.ts'

export type SessionObservation = EventPayloads['session.observed']

export function latestSessionObservations(_events: readonly DomainEvent[]): Map<SessionId, SessionObservation> {
  throw new Error('latestSessionObservations 尚未实现（tests/rules/plan-timeline.pending）')
}

export function sessionObservedPayloads(
  _latest: ReadonlyMap<SessionId, SessionObservation>,
  _sessions: readonly ObservedSession[],
): readonly SessionObservation[] {
  throw new Error('sessionObservedPayloads 尚未实现（tests/rules/plan-timeline.pending）')
}

export interface SessionObserver {
  observe(): Promise<number>
}

export function createSessionObserver(_deps: { readonly projectId: ProjectId; readonly ports: Ports }): SessionObserver {
  return {
    observe: async () => {
      throw new Error('observe 尚未实现（tests/rules/plan-timeline.pending）')
    },
  }
}

export interface TimelineWindow {
  readonly from?: IsoTime
  readonly to?: IsoTime
  readonly bucketMinutes?: number
}

export interface PlanTimelineInput {
  readonly now: IsoTime
  readonly plan: Plan
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
  readonly events: readonly DomainEvent[]
  readonly window?: TimelineWindow
}

export function planTimeline(_input: PlanTimelineInput): PlanTimeline {
  throw new Error('planTimeline 尚未实现（tests/rules/plan-timeline.pending）')
}

export interface DeadlineDeps {
  readonly projectId: ProjectId
  readonly ports: Ports
  readonly store: PlanStore
}

export interface DeadlineCommand {
  setDeadline(planId: PlanId, deadline: string | null): Promise<{ readonly ok: boolean; readonly rev: number }>
}

export function createDeadlineCommand(_deps: DeadlineDeps): DeadlineCommand {
  return {
    setDeadline: async () => {
      throw new Error('setDeadline 尚未实现（tests/rules/plan-timeline.pending）')
    },
  }
}
