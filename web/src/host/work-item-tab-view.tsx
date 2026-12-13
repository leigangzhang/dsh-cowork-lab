/**
 * 宿主标签里的工作项加载器（T-0030）：把 useWorkItem 接到 WorkItemTab。
 * 放在 host/ 是因为它是模拟宿主的部分；面板侧的 WorkItemTab 保持纯展示、只吃 WorkItemView。
 */
import { useCallback, useMemo, type ReactElement } from 'react'
import { DEFAULT_RUN_PARAMS, type Feature, type Task, type TopicView, type WorkItemId } from '../../../src/protocol/index.ts'
import { useLivePanel, type LiveCore, type LiveProjectionState } from '../panel/live.ts'
import { useWorkItem } from '../panel/work-item-data.ts'
import { WorkItemTab } from '../panel/work-item-tab.tsx'
import { workItemActions } from '../panel/work-item-actions.ts'
import { useWorkItemSummaries } from '../panel/work-item-list.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { openCoworkPanel, openWorkItem, type SimulatedEventStream } from './host-sim.ts'

export interface WorkItemTabHostProps {
  readonly live: LiveCore
  readonly stream: SimulatedEventStream
  readonly workItemId: WorkItemId
}

type PanelProjection = LiveProjectionState['projection']
type PanelRuntime = LiveProjectionState['runtime']

function findTask(projection: PanelProjection, taskId: Task['taskId'] | null): Task | null {
  if (taskId === null) return null
  return projection.tasks.get(taskId) ?? null
}

function findFeature(projection: PanelProjection, task: Task | null): Feature | null {
  if (task === null) return null
  return projection.features.get(task.featureId) ?? null
}

function findTopic(runtime: PanelRuntime, feature: Feature | null): TopicView | null {
  const topicId = feature?.topicId
  if (topicId === null || topicId === undefined) return null
  return runtime?.topics.find((candidate) => candidate.topicId === topicId) ?? null
}

function isTopicActive(topic: TopicView | null, task: Task | null): boolean {
  if (topic === null || task === null) return false
  return task.status !== 'done' && task.status !== 'cancelled'
}

function taskRefOf(task: Task | null): { readonly taskId: string; readonly title: string } | null {
  return task === null ? null : { taskId: task.taskId, title: task.title }
}

export function WorkItemTabHost({ live, stream, workItemId }: WorkItemTabHostProps): ReactElement {
  const state = useWorkItem(live, workItemId, stream)
  const actions = useMemo(() => workItemActions(live.workItems, workItemId), [live, workItemId])
  const panel = useLivePanel(stream, live)
  const summaries = useWorkItemSummaries(live, panel.projection)
  // 正文里的图表链接：按路径找到对应工作项，在右侧栏开它的标签（与工作项列表同一入口）。
  const openPath = useCallback((path: string): void => {
    const hit = summaries?.find((entry) => entry.view.item.path === path)
    if (hit !== undefined) openWorkItem(hit.view.item.workItemId, hit.view.item.title)
  }, [summaries])
  if (!state.loaded) {
    return <p className="cwl-work-item-loading" data-testid="work-item-loading">正在读取文档…</p>
  }
  if (state.view === null) {
    return (
      <EmptyState className="cwl-empty" role="status" testId="work-item-missing">
        工作项不存在或已被删除。
      </EmptyState>
    )
  }
  const task = findTask(panel.projection, state.view.item.taskId)
  const feature = findFeature(panel.projection, task)
  const topic = findTopic(panel.runtime, feature)
  const topicName = topic?.title ?? null
  return (
    <WorkItemTab
      view={state.view}
      actions={actions}
      task={taskRefOf(task)}
      topicName={topicName}
      topicActive={isTopicActive(topic, task)}
      topicTitle={topicName}
      onBack={() => openCoworkPanel('work-items')}
      utcOffsetMinutes={DEFAULT_RUN_PARAMS.utcOffsetMinutes}
      onOpenPath={openPath}
    />
  )
}
