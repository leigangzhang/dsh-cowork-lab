/**
 * 列表视图（T-0027；T-0051 补筛选 / 列 / 行展开 / 排序）：计划页的视图之一，DAG 才是默认视图。
 *
 * 筛选 chip 按 TASK_STATUS 归类（组头计数跟着筛选变）：
 * - 全部：所有状态（含 cancelled）
 * - 运行中：reserved / dispatched / running
 * - 待你审核：reported / in_review / merge_ready
 * - 异常：blocked / suspect / replanning（受阻、疑似停滞、重规划）
 * - 排队：pending / ready
 * - 已完成：done
 *
 * 列：任务（任务号 + 标题）/ 状态 / 依赖（前驱任务号）/ 用时（活跃耗时，超过契约估计变琥珀）/
 * 预计（契约估计分钟）/ 更新（lastProgressAt 的相对时间）/ 行尾入口（有工作项的「会话」）。
 * 开工 / 完成 / token 收进行展开；同一时刻只展开一行，组头可折叠。
 * 排序只作用于组内：点表头的任务 / 状态 / 用时，再点反向；默认保持计划顺序。
 *
 * 数据全部来自 PlanViewData / Projection；状态标签、色调、时间格式化沿用 plan-view-data.ts。
 *
 * 没做的：
 * - 「收件箱」入口：需要知道任务有没有待处理 InboxItem。Projection 有 inbox，但 PlanViewData 不带，
 *   PlanViews / cowork-panel 也不在本工单 writeSet，传不进来；先只做「会话」，收件箱入口留给 Claude。
 * - 「上下文」列、组头的主题名 / 续 N、只看关键路径：要协议或核心数据，工单第 7 条已说先不做。
 * 窄屏（容器 ≤ 360px）只留任务、状态、用时、预计。
 */
import { Fragment, useEffect, useMemo, useState, type ReactElement } from 'react'
import {
  DEFAULT_RUN_PARAMS,
  SIZE_ESTIMATE_MINUTES,
  TASK_STATUSES,
  type FeatureId,
  type IsoTime,
  type Task,
  type TaskId,
  type TaskStatus,
} from '../../../src/protocol/index.ts'
import { effectiveRunParams, taskPredecessors, type TaskObservation } from '../../../src/core/index.ts'
import { openWorkItem } from '../host/host-sim.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import {
  formatClock,
  formatMinutes,
  formatTokens,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
  type PlanViewData,
} from './plan-view-data.ts'
import { ensurePlanListStyles } from './plan-list-styles.ts'

ensurePlanListStyles()

const FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '运行中' },
  { id: 'review', label: '待你审核' },
  { id: 'attention', label: '异常' },
  { id: 'waiting', label: '排队' },
  { id: 'done', label: '已完成' },
] as const
type TaskFilter = (typeof FILTERS)[number]['id']

const FILTER_STATUSES: Readonly<Record<Exclude<TaskFilter, 'all'>, ReadonlySet<TaskStatus>>> = {
  active: new Set(['reserved', 'dispatched', 'running']),
  review: new Set(['reported', 'in_review', 'merge_ready']),
  attention: new Set(['blocked', 'suspect', 'replanning']),
  waiting: new Set(['pending', 'ready']),
  done: new Set(['done']),
}

function matchesFilter(filter: TaskFilter, status: TaskStatus): boolean {
  if (filter === 'all') return true
  return FILTER_STATUSES[filter].has(status)
}

type SortKey = 'taskId' | 'status' | 'active'
interface SortState {
  readonly key: SortKey
  /** 1 升序，-1 降序。 */
  readonly direction: 1 | -1
}

/** 组内排序；null 表示保持计划顺序。activeMinutes 为 null 的行无论升降都排在最后。 */
function sortTasks(
  tasks: readonly Task[],
  observations: ReadonlyMap<TaskId, TaskObservation>,
  sort: SortState | null,
): readonly Task[] {
  if (sort === null) return tasks
  return [...tasks].sort((left, right) => {
    const leftObservation = observations.get(left.taskId)
    const rightObservation = observations.get(right.taskId)
    if (leftObservation === undefined || rightObservation === undefined) return 0
    if (sort.key === 'taskId') {
      return left.taskId.localeCompare(right.taskId, undefined, { numeric: true }) * sort.direction
    }
    if (sort.key === 'status') {
      return (
        TASK_STATUSES.indexOf(leftObservation.status) - TASK_STATUSES.indexOf(rightObservation.status)
      ) * sort.direction
    }
    const leftMinutes = leftObservation.activeMinutes
    const rightMinutes = rightObservation.activeMinutes
    if (leftMinutes === null && rightMinutes === null) return 0
    if (leftMinutes === null) return 1
    if (rightMinutes === null) return -1
    return (leftMinutes - rightMinutes) * sort.direction
  })
}

/** lastProgressAt → 「刚刚 / N 分前 / N 小时前 / N 天前」；没有写「—」。 */
function relativeUpdate(at: IsoTime | null, now: IsoTime): string {
  if (at === null) return '—'
  const minutes = (Date.parse(now) - Date.parse(at)) / 60_000
  if (!Number.isFinite(minutes)) return '—'
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${Math.round(minutes)} 分前`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小时前`
  return `${Math.floor(minutes / (24 * 60))} 天前`
}

interface TaskGroup {
  readonly featureId: FeatureId
  readonly title: string
  readonly tasks: readonly Task[]
}

/** 按 Feature 顺序分组；任务的 Feature 不在 features 里时按 featureId 补一组，不丢任务。 */
function groupTasks(data: PlanViewData): readonly TaskGroup[] {
  const tasksByFeature = new Map<FeatureId, Task[]>()
  for (const task of data.tasks) {
    const tasks = tasksByFeature.get(task.featureId) ?? []
    tasks.push(task)
    tasksByFeature.set(task.featureId, tasks)
  }

  const groups: TaskGroup[] = []
  for (const feature of data.features) {
    const tasks = tasksByFeature.get(feature.featureId)
    if (tasks === undefined) continue
    tasksByFeature.delete(feature.featureId)
    groups.push({ featureId: feature.featureId, title: feature.title, tasks })
  }
  for (const [featureId, tasks] of tasksByFeature) {
    groups.push({ featureId, title: featureId, tasks })
  }
  return groups
}

export interface PlanListProps {
  readonly data: PlanViewData
  readonly focusTaskId?: string | null
  readonly focusNonce?: number
  readonly onFocusInbox?: (itemId: string) => void
}

export function PlanList({
  data,
  focusTaskId = null,
  focusNonce = 0,
  onFocusInbox,
}: PlanListProps): ReactElement {
  const utcOffset = effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params.utcOffsetMinutes
  const observations = useMemo(
    () => new Map(data.observation.tasks.map((observation) => [observation.taskId, observation])),
    [data.observation.tasks],
  )
  const predecessors = useMemo(
    () => taskPredecessors({ features: data.features, tasks: data.tasks }),
    [data.features, data.tasks],
  )
  const successors = useMemo(() => {
    const map = new Map<TaskId, TaskId[]>()
    for (const task of data.tasks) {
      for (const pred of predecessors.get(task.taskId) ?? []) {
        const list = map.get(pred.taskId) ?? []
        list.push(task.taskId)
        map.set(pred.taskId, list)
      }
    }
    return map
  }, [data.tasks, predecessors])
  const criticalSet = useMemo(() => new Set(data.criticalPath), [data.criticalPath])
  const [filter, setFilter] = useState<TaskFilter>('all')
  const [criticalOnly, setCriticalOnly] = useState(false)
  const [sort, setSort] = useState<SortState | null>(null)
  const [expandedTaskId, setExpandedTaskId] = useState<TaskId | null>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<FeatureId>>(new Set())

  useEffect(() => {
    if (focusNonce > 0 && focusTaskId !== null) {
      setFilter('all')
      setCriticalOnly(false)
      setExpandedTaskId(focusTaskId)
    }
  }, [focusTaskId, focusNonce])

  if (data.tasks.length === 0) {
    return (
      <p className="cwl-plan-empty" data-testid="plan-list-empty">
        这个计划还没有任务。
      </p>
    )
  }

  const counts = data.observation.counts
  const filterCounts: Readonly<Record<TaskFilter, number>> = {
    all: counts.total,
    active: counts.active,
    review: counts.review,
    attention: counts.attention,
    waiting: counts.waiting,
    done: counts.done,
  }
  const groups = groupTasks(data)
    .map((group) => ({
      ...group,
      tasks: sortTasks(
        group.tasks.filter(
          (task) => matchesFilter(filter, task.status) && (!criticalOnly || criticalSet.has(task.taskId)),
        ),
        observations,
        sort,
      ),
    }))
    .filter((group) => group.tasks.length > 0)

  const chooseFilter = (next: TaskFilter): void => {
    setFilter(next)
    setExpandedTaskId(null)
  }

  const toggleSort = (key: SortKey): void => {
    setSort((previous) =>
      previous?.key === key
        ? { key, direction: previous.direction === 1 ? -1 : 1 }
        : { key, direction: 1 },
    )
  }

  const toggleTask = (taskId: TaskId): void => {
    setExpandedTaskId((previous) => (previous === taskId ? null : taskId))
  }

  const toggleGroup = (featureId: FeatureId): void => {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(featureId)) next.delete(featureId)
      else next.add(featureId)
      return next
    })
  }

  const sortMark = (key: SortKey): string => {
    if (sort?.key !== key) return ''
    return sort.direction === 1 ? ' ↑' : ' ↓'
  }

  const sortData = (key: SortKey): Readonly<Record<string, string | undefined>> => ({
    'data-sort': sort?.key === key ? (sort.direction === 1 ? 'asc' : 'desc') : undefined,
  })

  return (
    <div className="cwl-plan-list" data-testid="plan-list">
      <div className="cwl-pl-filters" data-testid="plan-list-filters" role="group" aria-label="任务状态筛选">
        {FILTERS.map((entry) => (
          <Button
            key={entry.id}
            variant="secondary"
            className="cwl-btn cwl-pl-filter"
            testId={`plan-list-filter-${entry.id}`}
            ariaPressed={filter === entry.id}
            onClick={() => chooseFilter(entry.id)}
          >
            {entry.label}
            <span className="cwl-pl-filter-count" data-testid={`plan-list-count-${entry.id}`}>
              {filterCounts[entry.id]}
            </span>
          </Button>
        ))}
        {data.criticalPath.length > 0 ? (
          <Button
            variant="secondary"
            className="cwl-btn cwl-pl-filter cwl-pl-filter-cp"
            testId="plan-list-filter-critical"
            ariaPressed={criticalOnly}
            onClick={() => {
              setCriticalOnly((on) => !on)
              setExpandedTaskId(null)
            }}
          >
            只看关键路径
            <span className="cwl-pl-filter-count">{data.criticalPath.length}</span>
          </Button>
        ) : null}
      </div>

      <div className="cwl-plan-row cwl-plan-list-head" data-testid="plan-list-head">
        <span className="cwl-pl-task">
          <Button
            variant="secondary"
            className="cwl-btn cwl-pl-sort"
            testId="plan-list-sort-taskId"
            data={sortData('taskId')}
            onClick={() => toggleSort('taskId')}
          >
            任务<span className="cwl-pl-sort-mark">{sortMark('taskId')}</span>
          </Button>
        </span>
        <span>
          <Button
            variant="secondary"
            className="cwl-btn cwl-pl-sort"
            testId="plan-list-sort-status"
            data={sortData('status')}
            onClick={() => toggleSort('status')}
          >
            状态<span className="cwl-pl-sort-mark">{sortMark('status')}</span>
          </Button>
        </span>
        <span className="cwl-pl-col-deps">依赖</span>
        <span>
          <Button
            variant="secondary"
            className="cwl-btn cwl-pl-sort"
            testId="plan-list-sort-active"
            data={sortData('active')}
            onClick={() => toggleSort('active')}
          >
            用时<span className="cwl-pl-sort-mark">{sortMark('active')}</span>
          </Button>
        </span>
        <span className="cwl-pl-estimate">预计</span>
        <span className="cwl-pl-col-updated">更新</span>
        <span className="cwl-pl-col-entry" />
      </div>

      {groups.length === 0 ? (
        <p className="cwl-plan-empty" data-testid="plan-list-filter-empty">
          没有符合条件的任务。
        </p>
      ) : groups.map((group) => {
        const groupCollapsed = collapsed.has(group.featureId)
        const done = group.tasks.filter((task) => observations.get(task.taskId)?.status === 'done').length
        return (
          <section className="cwl-plan-group" data-testid={`plan-list-group-${group.featureId}`} key={group.featureId}>
            <h3 className="cwl-plan-group-h">
              <Button
                variant="secondary"
                className="cwl-btn cwl-pl-group-toggle"
                testId={`plan-list-group-toggle-${group.featureId}`}
                ariaExpanded={!groupCollapsed}
                ariaControls={groupCollapsed ? undefined : `plan-list-rows-${group.featureId}`}
                onClick={() => toggleGroup(group.featureId)}
              >
                <span className="cwl-pl-caret" aria-hidden="true">{groupCollapsed ? '▸' : '▾'}</span>
                <span className="cwl-pl-group-title">{group.title}</span>
                <span className="cwl-pl-group-count">· 完成 {done} / {group.tasks.length}</span>
              </Button>
            </h3>
            {groupCollapsed ? null : (
              <ul className="cwl-plan-rows" id={`plan-list-rows-${group.featureId}`}>
                {group.tasks.map((task) => {
                  const observation = observations.get(task.taskId)
                  if (observation === undefined) return null
                  const expanded = expandedTaskId === task.taskId
                  const estimateMinutes = SIZE_ESTIMATE_MINUTES[task.contract.estimate.size]
                  const overEstimate = observation.activeMinutes !== null
                    && observation.activeMinutes > estimateMinutes
                  const dependencyText = (predecessors.get(task.taskId) ?? [])
                    .map((predecessor) => predecessor.taskId)
                    .join('、') || '—'
                  const workItemId = task.workItemId
                  const sessionId = observation.sessionId
                  const pendingInbox = data.pendingInboxByTask.get(task.taskId) ?? null
                  const onCritical = criticalSet.has(task.taskId)
                  const succText = (successors.get(task.taskId) ?? []).join('、') || '—'
                  return (
                    <Fragment key={task.taskId}>
                      <li
                        className="cwl-plan-row"
                        data-testid={`plan-list-task-${task.taskId}`}
                        data-expanded={expanded ? 'true' : undefined}
                        data-critical={onCritical ? 'true' : undefined}
                        onClick={() => toggleTask(task.taskId)}
                      >
                        <span className="cwl-pl-task">
                          <Button
                            variant="secondary"
                            className="cwl-btn cwl-pl-task-btn"
                            testId={`plan-list-expand-${task.taskId}`}
                            ariaExpanded={expanded}
                            ariaControls={expanded ? `plan-list-detail-${task.taskId}` : undefined}
                            onClick={(event) => {
                              event.stopPropagation()
                              toggleTask(task.taskId)
                            }}
                          >
                            <span className="cwl-pl-caret" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                            <span className="cwl-pl-id">{task.taskId}</span>
                            <span className="cwl-pl-title" title={observation.title}>{observation.title}</span>
                          </Button>
                        </span>
                        <span className="cwl-plan-status" data-testid={`plan-list-status-${task.taskId}`}>
                          <Chip className="cwl-chip" tone={TASK_STATUS_TONE[observation.status]}>
                            {TASK_STATUS_LABEL[observation.status]}
                          </Chip>
                        </span>
                        <span
                          className="cwl-pl-col-deps"
                          title={dependencyText}
                          data-testid={`plan-list-deps-${task.taskId}`}
                        >
                          {dependencyText}
                        </span>
                        <span
                          className="cwl-pl-time"
                          data-over={overEstimate ? 'true' : undefined}
                          data-testid={`plan-list-time-${task.taskId}`}
                        >
                          {formatMinutes(observation.activeMinutes)}
                        </span>
                        <span className="cwl-pl-estimate" data-testid={`plan-list-estimate-${task.taskId}`}>
                          {formatMinutes(estimateMinutes)}
                        </span>
                        <span
                          className="cwl-pl-col-updated"
                          title={observation.lastProgressAt ?? undefined}
                          data-testid={`plan-list-updated-${task.taskId}`}
                        >
                          {relativeUpdate(observation.lastProgressAt, data.now)}
                        </span>
                        <span className="cwl-pl-col-entry" data-testid={`plan-list-entry-${task.taskId}`}>
                          {pendingInbox !== null && onFocusInbox !== undefined ? (
                            <Button
                              variant="ghost"
                              className="cwl-btn cwl-plan-open cwl-plan-open-inbox"
                              testId={`plan-open-inbox-${task.taskId}`}
                              title={pendingInbox.title}
                              onClick={(event) => {
                                event.stopPropagation()
                                onFocusInbox(pendingInbox.itemId)
                              }}
                            >
                              收件箱
                            </Button>
                          ) : null}
                          {workItemId !== null ? (
                            <Button
                              variant="ghost"
                              className="cwl-btn cwl-plan-open"
                              testId={`plan-open-work-item-${task.taskId}`}
                              title={sessionId ?? undefined}
                              onClick={(event) => {
                                event.stopPropagation()
                                openWorkItem(workItemId, task.title)
                              }}
                            >
                              会话
                            </Button>
                          ) : pendingInbox === null && sessionId !== null ? (
                            <span className="cwl-pl-entry-text" title={sessionId}>会话</span>
                          ) : pendingInbox === null ? '—' : null}
                        </span>
                      </li>
                      {expanded ? (
                        <li
                          className="cwl-pl-detail"
                          id={`plan-list-detail-${task.taskId}`}
                          data-testid={`plan-list-detail-${task.taskId}`}
                        >
                          <dl className="cwl-pl-facts">
                            <Fact label="会话" value={sessionId ?? '—'} />
                            <Fact label="开工" value={formatClock(observation.dispatchedAt, utcOffset)} />
                            <Fact label="完成" value={formatClock(observation.finishedAt, utcOffset)} />
                            <Fact label="活跃耗时" value={formatMinutes(observation.activeMinutes)} />
                            <Fact
                              label="token"
                              value={`${formatTokens(observation.tokens)} / ${formatTokens(observation.estimateTokens)}`}
                            />
                            <Fact label="派发" value={`${observation.attempts} 次`} />
                            <Fact label="后继" value={succText} />
                            {task.contract.inScope.length > 0 ? (
                              <Fact label="写集合" value={task.contract.inScope.join('、')} />
                            ) : null}
                          </dl>
                        </li>
                      ) : null}
                    </Fragment>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function Fact({ label, value }: { readonly label: string; readonly value: string }): ReactElement {
  return (
    <div className="cwl-pl-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
