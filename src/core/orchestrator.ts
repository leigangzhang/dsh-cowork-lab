/**
 * 编排器：把派发轮、上报处理、评审结果接到端口上。规则以 tests/rules/orchestrator.test.ts 为准。
 * 所有事件 projectId = deps.projectId，at = clock.now()；actor：派发与评审为 'plugin'，上报沿用 handleTaskReport 的 'topic'。
 * 每次 append 后把写入的每条事件经 publisher.publish(projectId, { type: 'event', event }) 推送。
 *
 * runRound()：
 * 1. snapshot = store.snapshot()。对 status 为 active 的计划里、status 为 pending 或 ready、且所属 Feature 未绑定主题（topicId 为 null）
 *    的任务，按快照顺序调用 topics.score(task, feature) 得到 candidates；其他任务不打分。
 * 2. round = planDispatchRound({ projectId, now, params, 快照里的 plans / features / tasks / assignments（按快照顺序），
 *    topics: topics.list(), runtime: topics.runtime(), candidates, newAssignmentId })。events 非空时一次 append。
 * 3. 按 dispatches 顺序逐个投递，text = renderDispatchText({ masterSessionId, plan, feature, task, previousHandoff: null })：
 *    - create：topicId = topics.create(route.profile)；sessionId = sessions.createTopicSession({ topicId, title: profile.title, seed: text })；
 *      topics.bindSession(topicId, sessionId)；事件：feature.topic_bound { featureId, topicId }、
 *      assignment.dispatched { assignmentId, topicId, sessionId, route: 'create' }、task.status_changed reserved → dispatched（delivered）。
 *    - rotate：sessionId = sessions.createTopicSession({ topicId, title: 该主题现有 title, seed: text })；topics.bindSession；
 *      事件：assignment.dispatched（route 'rotate'）、reserved → dispatched（delivered）。
 *    - reuse：sessions.prompt({ sessionId: route.sessionId, text, mode: 'queue' })；事件：assignment.dispatched（route 'reuse'）、
 *      reserved → dispatched（delivered）。
 *    - 任何一步抛错：事件 assignment.released { reason: 'dispatch_failed' }、task.status_changed reserved → ready
 *      （cause dispatch_failed，note = 错误的 message）；继续下一个投递。
 *    每个投递的事件一次 append。
 * 4. 返回 { dispatched: [{ taskId, assignmentId, topicId, sessionId, route: route.kind }], failed: [{ taskId, assignmentId, error }],
 *    waiting, skipped }（waiting、skipped 取派发轮的）。
 *
 * taskReport(caller, report)：
 *    snapshot；handleTaskReport({ task: 快照里的任务或 null, assignments: 该任务的全部 assignment, sessionTokens: sessions.listSessions()
 *    里 caller.sessionId 那一行的 totalTokens（没有该行为 null）, newMsgId, newInboxItemId, … })；TaskReportError 原样抛出、不写事件。
 *    事件一次 append；wakeMaster 为 true 时 sessions.wakeMaster(`【任务上报】<taskId> <kind>：<body>`)。返回 outcome.result。
 *
 * recordReview(taskId, verdict, note)（P1 简化：评审通过即视为已合并）：
 *    任务不存在或不是 in_review → 抛 IllegalTransitionError(当前状态或 'missing', 目标状态)，不写事件。
 *    pass：in_review → merge_ready（review_pass）、merge_ready → done（merged）、assignment.released { reason: 'done' }（该任务未释放的那条）。
 *    needs_revision：in_review → running（needs_revision，note）；再 sessions.prompt({ sessionId: 该 assignment 的 sessionId,
 *      text: `【评审退回】<taskId>：<note>`, mode: 'queue' })。
 */
import type {
  AssignmentId,
  CoworkTaskReportParams,
  CoworkTaskReportResult,
  InboxItemId,
  MessageId,
  ProjectId,
  SessionId,
  TaskId,
  TopicId,
} from '../protocol/index.ts'
import type { Ports, TopicDirectory } from '../ports/index.ts'
import type { DispatchRound, DispatchRoundInput } from './dispatch-round.ts'
import { NotImplementedError } from './errors.ts'
import type { PlanStore } from './plan-store.ts'

export interface OrchestratorDeps {
  readonly projectId: ProjectId
  readonly ports: Ports
  readonly store: PlanStore
  readonly topics: TopicDirectory
  /** master 会话 id，写在投递正文首行。 */
  readonly masterSessionId: string
  readonly params: DispatchRoundInput['params']
  readonly newAssignmentId: () => AssignmentId
  readonly newMsgId: () => MessageId
  readonly newInboxItemId: () => InboxItemId
}

export interface RoundReport {
  readonly dispatched: readonly {
    readonly taskId: TaskId
    readonly assignmentId: AssignmentId
    readonly topicId: TopicId
    readonly sessionId: SessionId
    readonly route: 'reuse' | 'create' | 'rotate'
  }[]
  readonly failed: readonly { readonly taskId: TaskId; readonly assignmentId: AssignmentId; readonly error: string }[]
  readonly waiting: DispatchRound['waiting']
  readonly skipped: DispatchRound['skipped']
}

export interface Orchestrator {
  runRound(): Promise<RoundReport>
  taskReport(caller: { readonly topicId: TopicId; readonly sessionId: SessionId }, report: CoworkTaskReportParams): Promise<CoworkTaskReportResult>
  recordReview(taskId: TaskId, verdict: 'pass' | 'needs_revision', note: string): Promise<void>
}

export function createOrchestrator(_deps: OrchestratorDeps): Orchestrator {
  throw new NotImplementedError('createOrchestrator')
}
