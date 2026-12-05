/**
 * 派发轮：把调度器和路由器接起来，算出一轮要写的事件和要执行的投递。纯函数，只做决定；
 * 建会话、投递、写 assignment.dispatched 由调用方（编排器）经端口执行。
 *
 * 规则（tests/rules/dispatch-round.test.ts 的表格用例是规则的可执行版本，以用例为准）：
 *
 * 1. 先跑 scheduleRound（now、params、plans、features、tasks、assignments 原样传入）。
 * 2. 每个 promotion 追加 task.status_changed { from: 'pending', to: 'ready', cause: 'deps_met', note: null }，
 *    按 promotions 顺序，排在所有其他事件之前。
 * 3. 按 reservations 顺序逐个路由：routeTask({ task, feature, topics, runtime, candidates: candidates[taskId] ?? [],
 *    params: { rotation, safetyMarginTokens } })。
 *    - wait：记入 waiting { taskId, topicId, reason }，不写事件、不消耗 assignmentId。
 *    - reuse / create / rotate：assignmentId = newAssignmentId()，依次追加
 *      a. assignment.reserved，assignment = {
 *           assignmentId, taskId, topicId: create 为 null、否则取路由结果的 topicId, sessionId: null,
 *           workItemId: task.workItemId, state: 'reserved', lockedPaths: reservation.lockedPaths,
 *           reservedAt: now, dispatchedAt: null, startedAt: null,
 *           leaseUntil: now + params.deadlines.dispatchToStartMinutes 分钟（ISO，毫秒精度，同 Date#toISOString）,
 *           deadlines: { ...params.deadlines, startToDoneMinutes: SIZE_ESTIMATE_MINUTES[estimate.size] × 2 },
 *           lastProgressAt: null, stalls: 0, resets: 0, tokensAtStart: null, tokensAtEnd: null }
 *      b. task.status_changed { from: 'ready', to: 'reserved', cause: 'scheduled', note: null }
 *      并记入 dispatches { assignmentId, taskId, featureId, route }。
 * 4. 同一轮内占用：一个主题被 reuse 或 rotate 之后，本轮后续路由把它当作正在运行（runtime.running = true；
 *    runtime 里没有该主题时补一条：running true、pendingReview false、上下文 null、inFlightPaths 空）。
 * 5. 所有事件 projectId = input.projectId，actor = 'plugin'，at = now。
 * 6. 输出：events 按上面的顺序；dispatches、waiting 按 reservations 顺序；skipped 原样取调度器的。
 */
import type {
  Assignment,
  AssignmentId,
  Feature,
  IsoTime,
  NewDomainEvent,
  Plan,
  ProjectId,
  RunParams,
  Task,
  TaskId,
  TopicId,
  TopicProfile,
  TopicRuntime,
} from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'
import type { RouteCandidateScore, RouteDecision } from './router.ts'
import type { SchedulerDecision } from './scheduler.ts'

export interface DispatchRoundInput {
  readonly projectId: ProjectId
  readonly now: IsoTime
  readonly params: Pick<RunParams, 'maxActiveTopics' | 'blackoutWindows' | 'utcOffsetMinutes' | 'deadlines' | 'rotation'> & {
    readonly safetyMarginTokens: number
  }
  readonly plans: readonly Plan[]
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
  readonly topics: readonly TopicProfile[]
  readonly runtime: readonly TopicRuntime[]
  /** 现有结构化匹配器对每个任务给出的分数；没有的任务按空列表。 */
  readonly candidates: Readonly<Record<TaskId, readonly RouteCandidateScore[]>>
  readonly newAssignmentId: () => AssignmentId
}

export interface PlannedDispatch {
  readonly assignmentId: AssignmentId
  readonly taskId: TaskId
  readonly featureId: Feature['featureId']
  readonly route: Exclude<RouteDecision, { readonly kind: 'wait' }>
}

export interface DispatchRound {
  readonly events: readonly NewDomainEvent[]
  readonly dispatches: readonly PlannedDispatch[]
  readonly waiting: readonly { readonly taskId: TaskId; readonly topicId: TopicId; readonly reason: 'busy' | 'pending_review' | 'path_conflict' }[]
  readonly skipped: SchedulerDecision['skipped']
}

export function planDispatchRound(_input: DispatchRoundInput): DispatchRound {
  throw new NotImplementedError('planDispatchRound')
}
