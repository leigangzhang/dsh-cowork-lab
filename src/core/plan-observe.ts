/**
 * 计划可视化与运行观测（P3）：列表、甘特、DAG 的数据，以及计划 / 任务的观测值。全部是纯函数，输入是投影快照
 * （面板的本地投影或 GET /snapshot），不读事件日志；唯一的例外是 suspensionsFrom。规则以
 * tests/rules/plan-observe.test.ts（模块 plan-observe）和 tests/rules/active-time.test.ts（模块 active-time）为准。
 *
 * 一、活跃时间（模块 active-time）
 *  - suspensionsFrom(events)：type 为 host.suspended 的事件，按 seq 升序取 { from, to }；to ≤ from 的丢弃。
 *  - activeMinutes(from, to, suspensions)：[from, to) 的分钟数，减去与各 suspension 的重叠；suspension 之间
 *    互相重叠的部分只扣一次。to ≤ from 时为 0。不取整。
 *
 * 二、前驱（taskPredecessors，模块 plan-observe）：输入同一计划的 features、tasks（按计划顺序）。每个任务的前驱依次是：
 *  1. task.dependsOn 里存在于 tasks 的任务，via 'task'，按 dependsOn 顺序；
 *  2. 第 1 步里没有同 Feature 的任务时（任务是所属 Feature 的入口）：所属 Feature 的 dependsOn 里每个 Feature D
 *     （按顺序；D 不在 features 里的跳过），D 的末端任务 = D 的任务里没有被 D 内其他任务依赖的，按 tasks 顺序，via 'feature'；
 *     已在列表里的不重复。所属 Feature 不在 features 里时没有这一步。
 *  返回 Map，按 tasks 顺序每个任务一项（没有前驱为空数组）。
 *
 * 三、dagLayout({ features, tasks })：
 *  - edges：按 tasks 顺序、每个任务按前驱顺序，{ from: 前驱 taskId, to: taskId, via }。
 *  - layer：没有前驱为 0；否则 1 + 各前驱 layer 的最大值。
 *  - order：同一 layer 内按（所属 Feature 在 features 里的下标，任务在 tasks 里的下标）升序从 0 编号；Feature 不在 features
 *    里的排在该层最后。
 *  - nodes 按 tasks 顺序；layers = 最大 layer + 1，没有任务为 0。假设无环（plan-validate 已拒绝环）。
 *
 * 四、单个任务的观测（observePlan 的 tasks 一项）：该任务的 assignments = taskId 相同的，按 reservedAt 升序（同时刻保持输入顺序）。
 *  - dispatchedAt：其中最早的非 null dispatchedAt；没有为 null。
 *  - finishedAt：任务状态为 done 或 cancelled 时，最晚的非 null releasedAt；否则（或没有）为 null。
 *  - sessionId、topicId、lastProgressAt：最后一条 assignment 的；没有 assignment 为 null。
 *  - activeMinutes：每条 dispatchedAt 非 null 的 assignment 取 activeMinutes(dispatchedAt, releasedAt ?? now, suspensions)
 *    求和；没有这样的 assignment 为 null。轮换、重新派发之间的空档不计。
 *  - tokens：每条 tokensAtStart、tokensAtEnd 都非 null 的 assignment 取 max(0, end − start) 求和；没有这样的为 null。
 *  - estimateTokens = contract.estimate.tokens；taskId、featureId、title、status、attempts 取任务的。
 *
 * 五、observePlan({ now, plan, features, tasks, assignments, suspensions })：只看 planId 等于 plan.planId 的 features、tasks，
 *  和 taskId 属于这些任务的 assignments。
 *  - tasks：每个任务一条（第四节），按 tasks 顺序。
 *  - counts：total；waiting = pending、ready；active = reserved、dispatched、running；review = reported、in_review、merge_ready；
 *    attention = blocked、suspect、replanning；done；cancelled。
 *  - tokensUsed：各任务 tokens 之和（null 计 0）。tokensEstimated：非 cancelled 任务的 estimateTokens 之和。
 *  - startedAt：各任务 dispatchedAt 的最早值；没有为 null。
 *  - activeMinutes：startedAt 为 null 时为 null；否则 activeMinutes(startedAt, end, suspensions)。计划 status 为 done 或 cancelled
 *    时 end = 各任务 finishedAt 的最晚值（都为 null 则 now），否则 end = now。
 *
 * 六、ganttLayout({ now, features, tasks, assignments })（模块 plan-observe）：每个任务一行，按 tasks 顺序。
 *  dispatchedAt、finishedAt 同第四节；dur = SIZE_ESTIMATE_MINUTES[contract.estimate.size] 分钟。
 *  - done：bar = { kind: 'done', start: dispatchedAt, end: finishedAt ?? dispatchedAt }；dispatchedAt 为 null 时 bar = null。
 *  - cancelled：dispatchedAt 非 null 时 { kind: 'cancelled', start: dispatchedAt, end: finishedAt ?? dispatchedAt }，否则 null。
 *  - 其他状态、dispatchedAt 非 null：{ kind: 'active', start: dispatchedAt, end: now }。
 *  - 其他状态、没派发过：{ kind: 'estimated', start: s, end: s + dur }，s = max(now, 各前驱（第二节）的 expectedEnd)。
 *  - expectedEnd（每行都给）：done / cancelled = bar.end，bar 为 null 时为 null（作为前驱时不约束）；
 *    active = max(now, dispatchedAt + dur)；estimated = bar.end。
 *  - from：所有 bar.start 的最小值；to：所有 bar.end 和非 null expectedEnd 的最大值；没有任何 bar 时 from = to = now。
 *  已知简化：不模拟并发槽位和 Feature 内串行，只按依赖估位。时间都输出 ISO（toISOString）。
 */
import type {
  Assignment,
  DomainEvent,
  Feature,
  FeatureId,
  IsoTime,
  Plan,
  SessionId,
  Task,
  TaskId,
  TaskStatus,
  TopicId,
} from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

const MINUTE_MS = 60_000

// ---------------------------------------------------------------------------
// 一、活跃时间
// ---------------------------------------------------------------------------

/** 宿主没有跑 tick 的一段时间（睡眠或卡住），左闭右开。 */
export interface Suspension {
  readonly from: IsoTime
  readonly to: IsoTime
}

export function suspensionsFrom(events: readonly DomainEvent[]): Suspension[] {
  const suspensions: Suspension[] = []
  for (const event of [...events].sort((left, right) => left.seq - right.seq)) {
    if (event.type !== 'host.suspended') continue
    if (Date.parse(event.payload.to) <= Date.parse(event.payload.from)) continue
    suspensions.push({ from: event.payload.from, to: event.payload.to })
  }
  return suspensions
}

export function activeMinutes(from: IsoTime, to: IsoTime, suspensions: readonly Suspension[]): number {
  const start = Date.parse(from)
  const end = Date.parse(to)
  if (end <= start) return 0

  // 先把每段睡眠裁到区间内，再合并重叠区间，保证同一段时间只扣一次。
  const overlaps = suspensions
    .map((suspension) => ({
      start: Math.max(start, Date.parse(suspension.from)),
      end: Math.min(end, Date.parse(suspension.to)),
    }))
    .filter((overlap) => overlap.end > overlap.start)
    .sort((left, right) => left.start - right.start)

  let suspended = 0
  let mergedStart = Number.NEGATIVE_INFINITY
  let mergedEnd = Number.NEGATIVE_INFINITY
  for (const overlap of overlaps) {
    if (overlap.start > mergedEnd) {
      if (mergedEnd > mergedStart) suspended += mergedEnd - mergedStart
      mergedStart = overlap.start
      mergedEnd = overlap.end
    } else if (overlap.end > mergedEnd) {
      mergedEnd = overlap.end
    }
  }
  if (mergedEnd > mergedStart) suspended += mergedEnd - mergedStart
  return (end - start - suspended) / MINUTE_MS
}

// ---------------------------------------------------------------------------
// 二、前驱；三、DAG
// ---------------------------------------------------------------------------

export interface Predecessor {
  readonly taskId: TaskId
  /** task：任务自己的 dependsOn；feature：经所属 Feature 的依赖接到上游 Feature 的末端任务。 */
  readonly via: 'task' | 'feature'
}

export interface PlanShape {
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
}

export function taskPredecessors(input: PlanShape): Map<TaskId, readonly Predecessor[]> {
  void input
  throw new NotImplementedError('taskPredecessors')
}

export interface DagNode {
  readonly taskId: TaskId
  readonly featureId: FeatureId
  readonly layer: number
  readonly order: number
}

export interface DagEdge {
  readonly from: TaskId
  readonly to: TaskId
  readonly via: Predecessor['via']
}

export interface DagLayout {
  readonly nodes: readonly DagNode[]
  readonly edges: readonly DagEdge[]
  readonly layers: number
}

export function dagLayout(input: PlanShape): DagLayout {
  void input
  throw new NotImplementedError('dagLayout')
}

// ---------------------------------------------------------------------------
// 四、五、运行观测
// ---------------------------------------------------------------------------

export interface TaskObservation {
  readonly taskId: TaskId
  readonly featureId: FeatureId
  readonly title: string
  readonly status: TaskStatus
  readonly attempts: number
  readonly sessionId: SessionId | null
  readonly topicId: TopicId | null
  readonly dispatchedAt: IsoTime | null
  readonly finishedAt: IsoTime | null
  readonly lastProgressAt: IsoTime | null
  readonly activeMinutes: number | null
  readonly tokens: number | null
  readonly estimateTokens: number
}

export interface PlanCounts {
  readonly total: number
  readonly waiting: number
  readonly active: number
  readonly review: number
  readonly attention: number
  readonly done: number
  readonly cancelled: number
}

export interface PlanObservation {
  readonly planId: Plan['planId']
  readonly counts: PlanCounts
  readonly tokensUsed: number
  readonly tokensEstimated: number
  readonly startedAt: IsoTime | null
  readonly activeMinutes: number | null
  readonly tasks: readonly TaskObservation[]
}

export interface ObservePlanInput {
  readonly now: IsoTime
  readonly plan: Plan
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
  readonly suspensions: readonly Suspension[]
}

export function observePlan(input: ObservePlanInput): PlanObservation {
  void input
  throw new NotImplementedError('observePlan')
}

// ---------------------------------------------------------------------------
// 六、甘特
// ---------------------------------------------------------------------------

export interface GanttBar {
  readonly kind: 'done' | 'cancelled' | 'active' | 'estimated'
  readonly start: IsoTime
  readonly end: IsoTime
}

export interface GanttRow {
  readonly taskId: TaskId
  readonly featureId: FeatureId
  readonly title: string
  readonly status: TaskStatus
  readonly bar: GanttBar | null
  readonly expectedEnd: IsoTime | null
}

export interface GanttLayout {
  readonly from: IsoTime
  readonly to: IsoTime
  readonly rows: readonly GanttRow[]
}

export interface GanttInput extends PlanShape {
  readonly now: IsoTime
  readonly assignments: readonly Assignment[]
}

export function ganttLayout(input: GanttInput): GanttLayout {
  void input
  throw new NotImplementedError('ganttLayout')
}
