/**
 * 主题与会话运行态（P8，协议 1.7.0，模块 runtime-view）：GET /runtime 与 SSE { type: 'runtime' } 的 RuntimeView。
 * 纯函数；输入是投影、主题目录的 list()、会话宿主的 listSessions() 和事件历史。规则以 tests/rules/runtime-view.test.ts 为准。
 *
 * runtimeView({ now, projection, topics, sessions, events })：at = now，seq = projection.seq。
 *
 * 一、每个 TopicProfile 一行（含 archived）。下面「在途」指 assignment 的 state ≠ released；「结束」指任务 done / cancelled。
 *  - featureIds：projection.features 里 topicId 等于本主题的，按 Map 顺序。
 *  - sessionId = topic.sessionId；session = sessions 里 sessionId 相同的那条（没有为 undefined）。
 *  - currentTaskId：topicId 等于本主题的在途 assignment 里 reservedAt 最晚的那条的 taskId（同时刻取 Map 里靠后的）；
 *    没有时取 featureIds 的任务（按 projection.tasks 顺序）里第一个未结束的；都没有为 null。
 *  - sessionState，按顺序命中即停：
 *    1. sessionId 为 null → none；
 *    2. topic.archived、session 为 undefined、或 session.archived → archived；
 *    3. session.pendingApprovalSince 非 null → awaiting_approval；
 *    4. currentTaskId 的任务状态是 suspect 且本主题有在途 assignment → unresponsive；
 *    5. session.running → running；否则 idle。
 *  - sessionStateSince：awaiting_approval = pendingApprovalSince；unresponsive = currentTaskId 最近一条
 *    task.status_changed（to = suspect）的 at；running / idle = 本会话最近一条 session.observed 且其 running 与 session.running
 *    相同的 at（没有为 null）；none / archived 为 null。
 *  - group，按顺序命中即停：topic.archived → resolved；currentTaskId 的任务状态是 blocked → blocked；本主题有在途 assignment
 *    → running；currentTaskId 非 null → queued；featureIds 非空且这些 Feature 的任务都已结束 → resolved；否则 idle。
 *  - resumeCount：assignment.dispatched 事件里 topicId 等于本主题且 route = rotate 的条数。
 *  - summary：message.posted 事件里 message.from 是 { role: 'topic', topicId: 本主题 } 的最后一条（按 seq），取 body 去首尾空白后
 *    的第一行再去首尾空白；超过 60 码点时取前 59 码点加「…」。没有为空串。
 *  - contextTokens、contextWindow：session 的；没有 session 为 null。
 *  - pendingInbox：projection.inbox 里 resolvedAt 为 null、taskId 属于 featureIds 的任务的条数。
 *  - title、archived 取 topic。
 *
 * 二、topics 排序：按 TOPIC_GROUPS 顺序；组内 sessionStateSince 降序（null 在后）；再按 topicId 升序。
 *
 * 三、health：在途且 dispatchedAt、sessionId 都非 null 的 assignment 的 sessionId 去重 = inFlight；其中任务状态是 suspect 的
 *  会话数 = suspect（同一会话有一条就算）；normal = inFlight − suspect。awaitingApproval = sessions 里未 archived 且
 *  pendingApprovalSince 非 null 的条数；oldestApprovalSince = 它们 pendingApprovalSince 的最小值，没有为 null。
 *
 * 四、maxContext：topics 里 contextTokens、contextWindow 都非 null 且 contextWindow > 0 的，取 contextTokens / contextWindow
 *  最大的（同比值取 topicId 小的）→ { topicId, tokens, window }；没有为 null。rotations：全部 route = rotate 的
 *  assignment.dispatched 条数。
 *
 * 五、runtimeChanged(prev, next)：prev 为 null 时 true；否则比较除 at、seq 以外的全部字段（深比较），不同为 true。
 *  插件在每个看门狗 tick 后算一次，runtimeChanged 为 true 才推 SSE。
 */
import type { ObservedSession } from '../ports/index.ts'
import type { DomainEvent, IsoTime, RuntimeView, TopicProfile } from '../protocol/index.ts'
import type { Projection } from './plan-projection.ts'

export interface RuntimeViewInput {
  readonly now: IsoTime
  readonly projection: Pick<Projection, 'seq' | 'features' | 'tasks' | 'assignments' | 'inbox'>
  readonly topics: readonly TopicProfile[]
  readonly sessions: readonly ObservedSession[]
  readonly events: readonly DomainEvent[]
}

export function runtimeView(_input: RuntimeViewInput): RuntimeView {
  throw new Error('runtimeView 尚未实现（tests/rules/runtime-view.pending）')
}

export function runtimeChanged(_prev: RuntimeView | null, _next: RuntimeView): boolean {
  throw new Error('runtimeChanged 尚未实现（tests/rules/runtime-view.pending）')
}
