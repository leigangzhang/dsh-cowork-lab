/**
 * 计划页三种视图（列表、甘特、DAG）与运行观测条共用的数据和词汇（P3，Claude 写）。
 *
 * - 数据只从本地投影来（`?demo=live` 的 Projection），不另造演示数据；观测值用核心的 observePlan / ganttLayout / dagLayout。
 * - 状态的中文标签和色调三种视图一致，统一从这里取，不在各视图里各写一份。
 * - 宿主睡眠区间（host.suspended）P7（1.4.0）起在投影里（projection.suspensions，GET /snapshot 带 suspensions），缺省就用它。
 */
import {
  type Assignment,
  type Feature,
  type FeatureId,
  type InboxItem,
  type IsoTime,
  type MessagePriority,
  type PatchProposal,
  type Plan,
  type PlanId,
  type RuntimeView,
  type Task,
  type TaskId,
  type TaskStatus,
  type TopicView,
} from '../../../src/protocol/index.ts'
import {
  ganttLayout,
  observePlan,
  taskEstimateMinutes,
  taskPredecessors,
  type PlanObservation,
  type Projection,
  type Suspension,
} from '../../../src/core/index.ts'
type ChipTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'model'

export const PLAN_VIEWS = [
  { id: 'list', label: '列表' },
  { id: 'gantt', label: '甘特' },
  { id: 'dag', label: 'DAG' },
] as const
export type PlanViewId = (typeof PLAN_VIEWS)[number]['id']

/** 一个计划在投影里的切片 + 观测值；三种视图的唯一输入。 */
export interface PlanViewData {
  readonly plan: Plan
  /** 本计划的 Feature，按投影插入顺序（即计划顺序）。 */
  readonly features: readonly Feature[]
  /** 本计划的任务，按投影插入顺序。 */
  readonly tasks: readonly Task[]
  /** 本计划任务的全部 assignment（含已释放的）。 */
  readonly assignments: readonly Assignment[]
  /** 视图的「现在」：live 里是核心的时钟，不是浏览器时间，保证截图稳定。 */
  readonly now: IsoTime
  readonly observation: PlanObservation
  /** P5：本计划待批准的补丁提案（status = open，取最新一份）；没有为 null。DAG 叠加预览。 */
  readonly proposal: PatchProposal | null
  /** P7：按 taskId 索引的未处理收件箱条目（取优先级最高、最早的一条），供列表/甘特/DAG 跳转。 */
  readonly pendingInboxByTask: ReadonlyMap<TaskId, InboxItem>
  /** P7：关键路径上的任务 ID（按依赖顺序，总耗时最长的非取消链）。 */
  readonly criticalPath: readonly TaskId[]
  /** P7：预计完成时间（来自 ganttLayout.to，没有任务条时为 null）。 */
  readonly estimatedFinishAt: IsoTime | null
  /** P8（1.7.0）：按 Feature.topicId 对应的运行态主题（续 N、上下文用量、主题标题）。 */
  readonly topicByFeature: ReadonlyMap<FeatureId, TopicView>
}

const PRIORITY_RANK: Readonly<Record<MessagePriority, number>> = { urgent: 0, high: 1, normal: 2, low: 3 }

/** 计算计划的关键路径：在非 cancelled 任务 DAG 上，按「实际或预计分钟数」求最长路径。 */
export function computeCriticalPath(
  features: readonly Feature[],
  tasks: readonly Task[],
  observation: PlanObservation,
): readonly TaskId[] {
  const activeTasks = tasks.filter((t) => t.status !== 'cancelled')
  if (activeTasks.length === 0) return []
  const obsById = new Map(observation.tasks.map((o) => [o.taskId, o]))
  const preds = taskPredecessors({ features, tasks: activeTasks })
  const weight = new Map<TaskId, number>()
  for (const task of activeTasks) {
    const obs = obsById.get(task.taskId)
    const est = obs?.estimateMinutes ?? taskEstimateMinutes(task.contract.estimate)
    const w = task.status === 'done'
      ? Math.max(1, obs?.activeMinutes ?? est)
      : Math.max(est, obs?.activeMinutes ?? 0)
    weight.set(task.taskId, w)
  }

  const dist = new Map<TaskId, number>()
  const prev = new Map<TaskId, TaskId | null>()
  const visit = (id: TaskId, stack: Set<TaskId>): number => {
    const cached = dist.get(id)
    if (cached !== undefined) return cached
    if (stack.has(id)) return weight.get(id) ?? 1
    stack.add(id)
    let bestPred: TaskId | null = null
    let bestDist = 0
    for (const p of preds.get(id) ?? []) {
      const d = visit(p.taskId, stack)
      if (d > bestDist) {
        bestDist = d
        bestPred = p.taskId
      }
    }
    stack.delete(id)
    const total = bestDist + (weight.get(id) ?? 1)
    dist.set(id, total)
    prev.set(id, bestPred)
    return total
  }

  let endTask: TaskId | null = null
  let maxDist = -1
  for (const task of activeTasks) {
    const d = visit(task.taskId, new Set())
    if (d > maxDist) {
      maxDist = d
      endTask = task.taskId
    }
  }
  const path: TaskId[] = []
  for (let cur = endTask; cur !== null; cur = prev.get(cur) ?? null) {
    path.push(cur)
  }
  return path.reverse()
}

export function planViewData(
  projection: Projection,
  planId: PlanId,
  now: IsoTime,
  suspensions: readonly Suspension[] = projection.suspensions,
  runtime: RuntimeView | null = null,
): PlanViewData | null {
  const plan = projection.plans.get(planId)
  if (plan === undefined) return null
  const features = [...projection.features.values()].filter((feature) => feature.planId === planId)
  const tasks = [...projection.tasks.values()].filter((task) => task.planId === planId)
  const taskIds = new Set(tasks.map((task) => task.taskId))
  const assignments = [...projection.assignments.values()].filter((assignment) => taskIds.has(assignment.taskId))
  const observation = observePlan({ now, plan, features, tasks, assignments, suspensions })
  const open = [...projection.proposals.values()].filter(
    (proposal) => proposal.planId === planId && proposal.status === 'open',
  )
  const proposal = open[open.length - 1] ?? null

  const pendingInboxByTask = new Map<TaskId, InboxItem>()
  const openInbox = [...projection.inbox.values()]
    .filter((item) => item.resolvedAt === null && item.taskId !== null && taskIds.has(item.taskId))
    .sort(
      (a, b) =>
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
        || Date.parse(a.createdAt) - Date.parse(b.createdAt),
    )
  for (const item of openInbox) {
    if (item.taskId !== null && !pendingInboxByTask.has(item.taskId)) {
      pendingInboxByTask.set(item.taskId, item)
    }
  }

  const criticalPath = computeCriticalPath(features, tasks, observation)
  const gantt = ganttLayout({ now, features, tasks, assignments })
  const hasBars = gantt.rows.some((row) => row.bar !== null)
  const estimatedFinishAt = hasBars ? gantt.to : null

  const topicByFeature = new Map<FeatureId, TopicView>()
  if (runtime !== null) {
    const topicById = new Map(runtime.topics.map((topic) => [topic.topicId, topic]))
    for (const feature of features) {
      if (feature.topicId === null) continue
      const topic = topicById.get(feature.topicId)
      if (topic !== undefined) topicByFeature.set(feature.featureId, topic)
    }
  }

  return {
    plan,
    features,
    tasks,
    assignments,
    now,
    observation,
    proposal,
    pendingInboxByTask,
    criticalPath,
    estimatedFinishAt,
    topicByFeature,
  }
}

export type PlanListFilterId = 'all' | 'active' | 'review' | 'attention' | 'waiting' | 'done'

export interface TaskListDisplay {
  readonly label: string
  readonly tone: ChipTone
  /** 列表筛选归类；cancelled 不进子筛选（只在「全部」里出现）。 */
  readonly filter: Exclude<PlanListFilterId, 'all'> | null
  /** 列表行高亮与蓝色进度条（进行中 / 合并中）。 */
  readonly running: boolean
}

/** 列表视图的状态文案、色调与筛选归类（由 TaskStatus + 待处理收件箱推出，不改核心 counts）。 */
export function taskListDisplay(status: TaskStatus, pendingInbox: InboxItem | null): TaskListDisplay {
  switch (status) {
    case 'done':
      return { label: '已合并', tone: 'ok', filter: 'done', running: false }
    case 'merge_ready':
      return { label: '合并中', tone: 'accent', filter: 'active', running: true }
    case 'reserved':
    case 'dispatched':
    case 'running':
      return { label: '进行中', tone: 'accent', filter: 'active', running: true }
    case 'blocked':
      return pendingInbox !== null
        ? { label: '冲突 · 待审核', tone: 'danger', filter: 'review', running: false }
        : { label: '受阻', tone: 'warn', filter: 'attention', running: false }
    case 'suspect':
      return { label: '无响应', tone: 'warn', filter: 'attention', running: false }
    case 'reported':
      return { label: '已上报', tone: 'model', filter: 'review', running: false }
    case 'in_review':
      return { label: '评审中', tone: 'model', filter: 'review', running: false }
    case 'replanning':
      return { label: '重规划', tone: 'warn', filter: 'attention', running: false }
    case 'pending':
    case 'ready':
      return { label: '排队', tone: 'neutral', filter: 'waiting', running: false }
    case 'cancelled':
      return { label: '已取消', tone: 'neutral', filter: null, running: false }
  }
}

export const TASK_STATUS_LABEL: Readonly<Record<TaskStatus, string>> = {
  pending: '等依赖',
  ready: '就绪',
  reserved: '已预留',
  dispatched: '已派发',
  running: '进行中',
  reported: '已上报',
  in_review: '评审中',
  merge_ready: '待合并',
  done: '完成',
  blocked: '受阻',
  suspect: '疑似停滞',
  replanning: '重规划',
  cancelled: '已取消',
}

/** 状态色调：等待 neutral、在跑 accent、评审 model、需处理 warn / danger、完成 ok。 */
export const TASK_STATUS_TONE: Readonly<Record<TaskStatus, ChipTone>> = {
  pending: 'neutral',
  ready: 'neutral',
  reserved: 'accent',
  dispatched: 'accent',
  running: 'accent',
  reported: 'model',
  in_review: 'model',
  merge_ready: 'model',
  done: 'ok',
  blocked: 'warn',
  suspect: 'danger',
  replanning: 'warn',
  cancelled: 'neutral',
}

/** 分钟 → 「1 小时 5 分」「42 分」；null → 「—」。 */
export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '—'
  const total = Math.round(minutes)
  if (total < 60) return `${total} 分`
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return rest === 0 ? `${hours} 小时` : `${hours} 小时 ${rest} 分`
}

/** token → 「8.0k」「1.2M」；null → 「—」。 */
export function formatTokens(tokens: number | null): string {
  if (tokens === null) return '—'
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`
  return String(tokens)
}

/** ISO → 本地「HH:MM」（按运行参数的 utcOffsetMinutes，不用浏览器时区，截图稳定）；null → 「—」。 */
export function formatClock(at: IsoTime | null, utcOffsetMinutes: number): string {
  if (at === null) return '—'
  const local = new Date(Date.parse(at) + utcOffsetMinutes * 60_000)
  const hh = String(local.getUTCHours()).padStart(2, '0')
  const mm = String(local.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}
