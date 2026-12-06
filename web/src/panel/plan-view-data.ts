/**
 * 计划页三种视图（列表、甘特、DAG）与运行观测条共用的数据和词汇（P3，Claude 写）。
 *
 * - 数据只从本地投影来（`?demo=live` 的 Projection），不另造演示数据；观测值用核心的 observePlan / ganttLayout / dagLayout。
 * - 状态的中文标签和色调三种视图一致，统一从这里取，不在各视图里各写一份。
 * - 宿主睡眠区间（host.suspended）P7（1.4.0）起在投影里（projection.suspensions，GET /snapshot 带 suspensions），缺省就用它。
 */
import type { Assignment, Feature, IsoTime, PatchProposal, Plan, PlanId, Task, TaskStatus } from '../../../src/protocol/index.ts'
import { observePlan, type PlanObservation, type Projection, type Suspension } from '../../../src/core/index.ts'
import type { ChipTone } from '../shared/ui/chip.tsx'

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
}

export function planViewData(
  projection: Projection,
  planId: PlanId,
  now: IsoTime,
  suspensions: readonly Suspension[] = projection.suspensions,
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
  return { plan, features, tasks, assignments, now, observation, proposal }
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
