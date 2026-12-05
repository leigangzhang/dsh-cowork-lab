/**
 * cowork_task_report 的处理：主题会话上报 → 事件 + 回给主题的结果 + 是否唤醒 master。纯函数；
 * 写事件、唤醒 master 由调用方执行。规则以 tests/rules/task-report.test.ts 为准。
 *
 * 一、拒绝（按此顺序检查，命中即抛 TaskReportError，不写事件、不消耗 id）：
 *    body_too_long（body 超过 MESSAGE_BODY_MAX_CHARS）→ unknown_task（task 为 null）→
 *    task_not_active（任务状态不是 dispatched / running / blocked / suspect）→
 *    not_assigned（该任务没有 state 为 dispatched 或 running 的 assignment，或它的 topicId ≠ caller.topicId）→
 *    missing_handoff（kind = done 而没有 handoff）。
 *
 * 二、事件（projectId、actor = 'topic'、at = now），按顺序：
 *    1. message.posted：msgId = newMsgId()，from = { role: 'topic', topicId, sessionId }（取 caller），to = { role: 'master' }，
 *       kind = report.kind（blocked 记为 'blocker'），taskId，planRev = report.planRev，body，refs = report.refs ?? []，
 *       createdAt = now；priority / needsReply / dedupeKey 按表：
 *         progress → low / false / `progress:<taskId>`；done → normal / false / null；
 *         blocked、question、conflict → high / true / null；replan-request → normal / true / null。
 *    2. assignment.progress { assignmentId, at: now, sessionTokens }。
 *    3. 唤醒：任务 dispatched → running（cause first_turn）；suspect → running（status_answered）；
 *       blocked 且 kind 为 progress 或 done → running（answered）。
 *    4. 按 kind：
 *       - done：先复核 handoff，问题按顺序收集：
 *           写任务（inScope 非空）且 head 为 null → `缺少 HEAD`；
 *           每个不在 inScope 内的 changedPaths（pathWithin；只读任务的任何改动都算）→ `越界改动：<path>`；
 *           每条 exitCode ≠ 0 的命令 → `命令失败：<command>（<exitCode>）`。
 *         没有问题：running → reported（reported_done）；reviewPolicy = none 时再 reported → done（accepted）
 *           并 assignment.released { reason: 'done' }；否则 reported → in_review（review_requested）。
 *         有问题：running → suspect（reported_done，note = 问题用「；」连接），并加收件箱条目（kind alert，标签「复核未过」，
 *           正文 = 每个问题一行「- 问题」，空一行，再接 report.body）。
 *       - blocked、conflict：状态不是 blocked 时 → blocked（blocker）。blocked 另加收件箱条目（kind blocker，标签「受阻」，正文 = body）。
 *       - progress、question、replan-request：不改状态。
 * 三、收件箱条目：itemId = newInboxItemId()，priority high，title = `<taskId> <标签>：<body 第一行去首尾空白后截到 40 码点>`，
 *    planId = task.planId，taskId，msgId，createdAt = now，resolvedAt = null；
 *    actions：blocker = [answer「回复」主操作, cancel「取消任务」]；alert = [accept「仍然接受」主操作, revise「退回修改」]。
 * 四、结果：{ ok: true, msgId, disposition, inboxItemId, taskStatus = 处理后的任务状态 }；
 *    disposition：写了收件箱 → inbox；question、conflict、replan-request → woke_master；其余 recorded。
 *    wakeMaster = disposition 为 woke_master。
 */
import type {
  Assignment,
  CoworkTaskReportParams,
  CoworkTaskReportResult,
  InboxItemId,
  IsoTime,
  MessageId,
  NewDomainEvent,
  ProjectId,
  SessionId,
  Task,
  TopicId,
} from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

export interface TaskReportInput {
  readonly projectId: ProjectId
  readonly now: IsoTime
  readonly report: CoworkTaskReportParams
  readonly caller: { readonly topicId: TopicId; readonly sessionId: SessionId }
  /** report.taskId 对应的任务；不存在为 null。 */
  readonly task: Task | null
  /** 该任务的全部 assignment（含已释放）。 */
  readonly assignments: readonly Assignment[]
  /** 上报时会话的累计 token 用量；拿不到为 null。 */
  readonly sessionTokens: number | null
  readonly newMsgId: () => MessageId
  readonly newInboxItemId: () => InboxItemId
}

export interface TaskReportOutcome {
  readonly events: readonly NewDomainEvent[]
  readonly result: CoworkTaskReportResult
  readonly wakeMaster: boolean
}

export function handleTaskReport(_input: TaskReportInput): TaskReportOutcome {
  throw new NotImplementedError('handleTaskReport')
}
