/**
 * 对账（P2）：进程启动时和每个看门狗 tick 调一次。读快照、session/list 和看门狗自己的历史信号，
 * 调 evaluateLeases，再把每条 finding 写成事件并执行处置。规则以 tests/rules/reconcile.test.ts 为准。
 * 不重启宿主、不中止回合、不归档会话；只经 SessionHost.prompt（steer）向主题会话注入。
 *
 * 一、watchdogLedger(input)（纯函数）：从历史 watchdog.signal 事件还原 evaluateLeases 的三个去重输入。
 *    只看 type 为 watchdog.signal 的事件，按 seq 顺序；dry-run 的信号与真实执行的同样计入（dry-run 期间也不重复记同一信号）。
 *    - openQueries：action = status_query 的信号，每个 assignment 只留最晚一条 { assignmentId, at: 事件 at }；
 *      该 assignment 在快照里已 released、或 lastProgressAt 不早于询问时间（已回应）的不算。
 *    - injections：action 为 status_query 或 resend_policies、且 sessionId 非 null 的信号 → { sessionId, at: 事件 at }，按 seq 顺序。
 *    - handledKeys：action = resend_policies 的 key；action = alert 的 key，当它的 inboxItemId 为 null（dry-run）
 *      或该收件箱条目在快照里还没 resolved（resolvedAt 为 null）时。去重，按首次出现的顺序。
 *    mark_suspect、reclaim 的信号不进 ledger（任务状态与 assignment 已表达）。
 *
 * 二、createReconciler(deps).reconcile({ dryRun })：
 *  1. now = clock.now()；snapshot = store.snapshot()；sessions = sessions.listSessions()；events = events.read()。
 *  2. findings = evaluateLeases({ now, 快照里的 plans / tasks / assignments（按快照顺序）, sessions, ...watchdogLedger(…) })。
 *  3. 按 findings 顺序逐条处理，每条的事件一次 append（actor = 'watchdog'，at = now，projectId = deps.projectId），
 *     写入后逐条经 publisher.publish(projectId, { type: 'event', event }) 推送。第一条事件总是
 *     watchdog.signal { kind, taskId, assignmentId, evidence, key, action, sessionId, dryRun, inboxItemId }。
 *     inboxItemId：不是 dry-run 且这条处置会写收件箱条目（alert；mark_suspect；reclaim 写任务）时 = newInboxItemId()，否则 null。
 *     dry-run 时只写这一条事件，不执行下面的处置、不调宿主。
 *  4. 处置（task = 快照里的任务）：
 *     - status_query：append 后 sessions.prompt({ sessionId, mode: 'steer', text:
 *         `【状态询问】<taskId>：看门狗发现 <kind>。请调用 cowork_task_report 报告当前状态（progress / blocked / done）。` })。
 *     - resend_policies：append 后 sessions.prompt({ sessionId, mode: 'steer', text:
 *         `【规则更新】policies rev <计划 policiesRev>：` + 每条 policy 一行 `\n- <text>` })。
 *       两种 prompt 抛错都吞掉（信号已记下，冷却照常生效），继续下一条。
 *     - mark_suspect：task.status_changed <当前> → suspect（cause lease_expired，note = evidence）；收件箱条目「疑似停滞」。
 *     - reclaim：assignment.released { reason: 'session_lost' }；然后
 *         只读任务（contract.inScope 为空）：当前状态能直接到 ready → ready（session_lost）；否则先 → suspect（session_lost）再 → ready（session_lost）。
 *         写任务：当前状态不是 suspect 且能到 suspect → suspect（session_lost）；不改别的；收件箱条目「会话丢失」。
 *         「能到」按 TASK_TRANSITIONS。
 *     - alert：收件箱条目，approval_pending 标签「审批挂起」，overrun 标签「超时」。
 *  5. 收件箱条目：inbox.item_added { item }，item = { itemId: inboxItemId, kind: 'alert', priority: 'high',
 *     title: `<taskId> <标签>：<evidence 第一行去首尾空白后截到 40 码点>`, body: evidence, planId: task.planId, taskId,
 *     msgId: null, sessionId: finding.sessionId, actions, createdAt: now, resolvedAt: null }。actions：
 *       审批挂起 → [open_session「打开会话」主操作]；超时 → [open_session「打开会话」主操作, cancel「取消任务」]；
 *       疑似停滞、会话丢失 → [requeue「重新派发」主操作, cancel「取消任务」]。
 *     事件顺序：watchdog.signal → assignment.released（reclaim）→ task.status_changed（按发生顺序）→ inbox.item_added。
 *  6. 返回 { dryRun, findings }。
 */
import type { Assignment, DomainEvent, InboxItem, InboxItemId, ProjectId } from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'
import type { PlanStore } from './plan-store.ts'
import type { WatchdogFinding, WatchdogInput } from './watchdog.ts'

export interface LedgerInput {
  /** 事件日志（可以含其他类型，只看 watchdog.signal）。 */
  readonly events: readonly DomainEvent[]
  readonly assignments: readonly Assignment[]
  readonly inbox: readonly InboxItem[]
}

export type WatchdogLedger = Pick<WatchdogInput, 'openQueries' | 'injections' | 'handledKeys'>

export function watchdogLedger(_input: LedgerInput): WatchdogLedger {
  throw new NotImplementedError('watchdogLedger')
}

export interface ReconcileDeps {
  readonly projectId: ProjectId
  readonly ports: Ports
  readonly store: PlanStore
  readonly newInboxItemId: () => InboxItemId
}

export interface ReconcileReport {
  readonly dryRun: boolean
  readonly findings: readonly WatchdogFinding[]
}

export interface Reconciler {
  reconcile(options: { readonly dryRun: boolean }): Promise<ReconcileReport>
}

export function createReconciler(_deps: ReconcileDeps): Reconciler {
  return {
    reconcile: async () => {
      throw new NotImplementedError('reconcile')
    },
  }
}
