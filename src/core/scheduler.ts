/**
 * 调度器：一轮调度 = 收集 ready 集 → 过滤硬约束 → 排序 → 预留。纯函数，同一项目串行调用。
 *
 * 规则（tests/rules/scheduler.test.ts 的表格用例是规则的可执行版本，以用例为准）：
 *
 * 1. 只看计划 status=active 的任务；其他计划里 pending / ready 的任务记 `plan_inactive`。
 * 2. 候选 = status 为 pending 或 ready 的任务，其他状态的任务不出现在输出里。依赖不满足记
 *    `deps_unmet`（ready 任务的依赖被重新打开时也一样）；pending 任务依赖满足就晋升（进
 *    `promotions`），本轮按 ready 继续参与。
 *    依赖满足 = dependsOn 里每个任务 status=done，且所属 Feature 的每个依赖 Feature
 *    满足「status=done，或它的未取消任务至少一个且全部 done」。
 * 3. 对 ready 任务依次检查，命中第一条即记为跳过原因：
 *    `gate_pending`（gate=pending，或 risk=high 且 gate≠passed）→
 *    `blackout`（now 落在任一 blackoutWindows 内，按 utcOffsetMinutes 换算本地时间，左闭右开，可跨午夜）。
 * 4. 剩下的任务排序：关键路径长度降序 → 计划 priority 降序 → readySince 升序（本轮晋升的按 now）→
 *    taskId 升序。关键路径长度 = 1 + 依赖它的未完成任务（直接依赖，或所在 Feature 依赖它的 Feature）
 *    的最大关键路径长度。
 * 5. 按序逐个预留，检查（命中即跳过）：
 *    `feature_serial`（同一 Feature 有任务处于活跃状态，或本轮已预留）→
 *    `path_locked`（inScope 与未释放 assignment 的 lockedPaths 或本轮已预留的写集合相交；只读任务免检）→
 *    `no_slot`（未释放 assignment 数 + 本轮预留数 ≥ maxActiveTopics）。
 * 6. 输出：promotions 按 taskId 升序；reservations 按预留顺序；skipped 按 taskId 升序。
 */
import type {
  Assignment,
  Feature,
  FeatureId,
  IsoTime,
  Plan,
  RepoPath,
  RunParams,
  Task,
  TaskId,
  TopicId,
} from '../protocol/index.ts'
import { scopesOverlap } from './paths.ts'

export interface SchedulerInput {
  readonly now: IsoTime
  readonly params: Pick<RunParams, 'maxActiveTopics' | 'blackoutWindows' | 'utcOffsetMinutes'>
  readonly plans: readonly Plan[]
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
}

export const SKIP_REASONS = [
  'plan_inactive',
  'deps_unmet',
  'gate_pending',
  'blackout',
  'feature_serial',
  'path_locked',
  'no_slot',
] as const
export type SkipReason = (typeof SKIP_REASONS)[number]

export interface Reservation {
  readonly taskId: TaskId
  readonly featureId: FeatureId
  /** Feature 已绑定的主题；未绑定为 null，由路由器决定。 */
  readonly topicId: TopicId | null
  readonly lockedPaths: readonly RepoPath[]
}

export interface SchedulerDecision {
  readonly promotions: readonly TaskId[]
  readonly reservations: readonly Reservation[]
  readonly skipped: readonly { readonly taskId: TaskId; readonly reason: SkipReason }[]
}

const ACTIVE_TASK_STATUSES: ReadonlySet<Task['status']> = new Set([
  'reserved',
  'dispatched',
  'running',
  'reported',
  'in_review',
  'merge_ready',
])

const MINUTES_PER_DAY = 1440

/** 字符串比较，不依赖本地化设置，保证输出顺序确定。 */
function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

/** `HH:MM` 换成一天内的分钟数。 */
function clockMinutes(text: string): number {
  const [hours, minutes] = text.split(':')
  return Number(hours) * 60 + Number(minutes)
}

/** now 按运行参数的时区换算成本地时间后，是否落在任一禁开时段内（左闭右开，可跨午夜）。 */
function isBlackout(
  now: IsoTime,
  windows: RunParams['blackoutWindows'],
  utcOffsetMinutes: number,
): boolean {
  const epochMs = Date.parse(now)
  if (Number.isNaN(epochMs)) return false
  const shifted = Math.floor(epochMs / 60_000) + utcOffsetMinutes
  const localMinutes = ((shifted % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return windows.some(({ from, to }) => {
    const start = clockMinutes(from)
    const end = clockMinutes(to)
    // 左闭右开区间 [start, end)；起止相同是空区间。
    if (start === end) return false
    return start < end
      ? localMinutes >= start && localMinutes < end
      : localMinutes >= start || localMinutes < end
  })
}

/** 未完成 = 既不是 done 也不是 cancelled。 */
function isUnfinished(task: Task): boolean {
  return task.status !== 'done' && task.status !== 'cancelled'
}

/**
 * 每个任务的关键路径长度：1 + 所有未完成下游任务（直接依赖本任务的，或所在 Feature
 * 依赖本任务所属 Feature 的）里最大的关键路径长度。
 */
function criticalPathLengths(
  tasks: readonly Task[],
  featureById: ReadonlyMap<FeatureId, Feature>,
  tasksByFeature: ReadonlyMap<FeatureId, readonly Task[]>,
): ReadonlyMap<TaskId, number> {
  const downstream = new Map<TaskId, Task[]>()
  const addDownstream = (upstreamId: TaskId, task: Task): void => {
    const list = downstream.get(upstreamId)
    if (list === undefined) downstream.set(upstreamId, [task])
    else list.push(task)
  }

  for (const task of tasks) {
    if (!isUnfinished(task)) continue
    for (const dependencyId of task.dependsOn) addDownstream(dependencyId, task)
    const feature = featureById.get(task.featureId)
    if (feature === undefined) continue
    for (const dependencyFeatureId of feature.dependsOn) {
      for (const upstream of tasksByFeature.get(dependencyFeatureId) ?? []) {
        addDownstream(upstream.taskId, task)
      }
    }
  }

  const memo = new Map<TaskId, number>()
  const visiting = new Set<TaskId>()
  const length = (taskId: TaskId): number => {
    const cached = memo.get(taskId)
    if (cached !== undefined) return cached
    // 依赖成环时按叶子处理，避免无限递归；计划校验会先拒绝环。
    if (visiting.has(taskId)) return 1
    visiting.add(taskId)
    let longest = 1
    for (const next of downstream.get(taskId) ?? []) {
      longest = Math.max(longest, 1 + length(next.taskId))
    }
    visiting.delete(taskId)
    memo.set(taskId, longest)
    return longest
  }

  const lengths = new Map<TaskId, number>()
  for (const task of tasks) lengths.set(task.taskId, length(task.taskId))
  return lengths
}

export function scheduleRound(input: SchedulerInput): SchedulerDecision {
  const planById = new Map(input.plans.map((plan) => [plan.planId, plan]))
  const featureById = new Map(input.features.map((feature) => [feature.featureId, feature]))
  const taskById = new Map(input.tasks.map((task) => [task.taskId, task]))
  const tasksByFeature = new Map<FeatureId, Task[]>()
  for (const task of input.tasks) {
    const list = tasksByFeature.get(task.featureId)
    if (list === undefined) tasksByFeature.set(task.featureId, [task])
    else list.push(task)
  }

  const isFeatureSatisfied = (featureId: FeatureId): boolean => {
    const feature = featureById.get(featureId)
    if (feature === undefined) return false
    if (feature.status === 'done') return true
    const liveTasks = (tasksByFeature.get(featureId) ?? []).filter((task) => task.status !== 'cancelled')
    return liveTasks.length > 0 && liveTasks.every((task) => task.status === 'done')
  }
  const dependenciesMet = (task: Task): boolean => {
    if (!task.dependsOn.every((dependencyId) => taskById.get(dependencyId)?.status === 'done')) return false
    const feature = featureById.get(task.featureId)
    return feature === undefined || feature.dependsOn.every(isFeatureSatisfied)
  }

  const promotions: TaskId[] = []
  const skipped: { readonly taskId: TaskId; readonly reason: SkipReason }[] = []
  const ready: { readonly task: Task; readonly readyAt: IsoTime }[] = []

  for (const task of input.tasks) {
    if (task.status !== 'pending' && task.status !== 'ready') continue
    if (planById.get(task.planId)?.status !== 'active') {
      skipped.push({ taskId: task.taskId, reason: 'plan_inactive' })
      continue
    }
    if (!dependenciesMet(task)) {
      skipped.push({ taskId: task.taskId, reason: 'deps_unmet' })
      continue
    }
    if (task.status === 'pending') {
      // 晋升只记事实；后面即使是禁开时段也照常晋升（用例「禁开时段内不预留，但照常晋升」）。
      promotions.push(task.taskId)
      ready.push({ task, readyAt: input.now })
    } else {
      ready.push({ task, readyAt: task.readySince ?? input.now })
    }
  }

  const blackout = isBlackout(input.now, input.params.blackoutWindows, input.params.utcOffsetMinutes)
  const candidates: { readonly task: Task; readonly readyAt: IsoTime }[] = []
  for (const entry of ready) {
    const { task } = entry
    const gatePending = task.gate === 'pending' || (task.contract.risk === 'high' && task.gate !== 'passed')
    if (gatePending) {
      skipped.push({ taskId: task.taskId, reason: 'gate_pending' })
      continue
    }
    if (blackout) {
      skipped.push({ taskId: task.taskId, reason: 'blackout' })
      continue
    }
    candidates.push(entry)
  }

  const criticalPaths = criticalPathLengths(input.tasks, featureById, tasksByFeature)
  const planPriority = (task: Task): number => planById.get(task.planId)?.priority ?? 0
  candidates.sort(
    (left, right) =>
      (criticalPaths.get(right.task.taskId) ?? 1) - (criticalPaths.get(left.task.taskId) ?? 1) ||
      planPriority(right.task) - planPriority(left.task) ||
      Date.parse(left.readyAt) - Date.parse(right.readyAt) ||
      compareText(left.task.taskId, right.task.taskId),
  )

  const activeAssignments = input.assignments.filter((assignment) => assignment.state !== 'released')
  const lockedPaths: RepoPath[] = activeAssignments.flatMap((assignment) => [...assignment.lockedPaths])
  const busyFeatures = new Set<FeatureId>()
  for (const task of input.tasks) {
    if (ACTIVE_TASK_STATUSES.has(task.status)) busyFeatures.add(task.featureId)
  }

  const reservations: Reservation[] = []
  const reservedFeatures = new Set<FeatureId>()
  const reservedPaths: RepoPath[] = []

  for (const { task } of candidates) {
    if (busyFeatures.has(task.featureId) || reservedFeatures.has(task.featureId)) {
      skipped.push({ taskId: task.taskId, reason: 'feature_serial' })
      continue
    }
    const scope = task.contract.inScope
    if (scope.length > 0 && scopesOverlap(scope, [...lockedPaths, ...reservedPaths])) {
      skipped.push({ taskId: task.taskId, reason: 'path_locked' })
      continue
    }
    if (activeAssignments.length + reservations.length >= input.params.maxActiveTopics) {
      skipped.push({ taskId: task.taskId, reason: 'no_slot' })
      continue
    }
    reservations.push({
      taskId: task.taskId,
      featureId: task.featureId,
      topicId: featureById.get(task.featureId)?.topicId ?? null,
      lockedPaths: [...scope],
    })
    reservedFeatures.add(task.featureId)
    reservedPaths.push(...scope)
  }

  return {
    promotions: [...promotions].sort(compareText),
    reservations,
    skipped: [...skipped].sort((left, right) => compareText(left.taskId, right.taskId)),
  }
}
