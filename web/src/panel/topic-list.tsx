/**
 * 主题列表（P1；P7 接 live 投影并按设计稿 Artboard 02 分组）：
 * - `?demo=p1`：`TopicList` 按行展示演示数据（保持原有基线与 e2e/topics.spec.ts）。
 * - `?demo=live`：`LiveTopicList` 从 Projection 派生，按「阻塞 / 运行中 / 排队 / 已解决（可折叠）」分组，
 *   点击行跳到计划视图选中对应任务，点击待审核徽标直接聚焦收件箱条目。
 *
 * 只拼共享控件；外观由 kit-styles.ts 的 `cwl-topic-*` 类决定。
 */
import { useMemo, useState, type ReactElement } from 'react'
import type { Feature, InboxItem, IsoTime, Task, TaskStatus } from '../../../src/protocol/index.ts'
import type { Projection } from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip, type ChipTone } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { DemoTopicRow } from './demo.ts'
import { formatMinutes, TASK_STATUS_LABEL, TASK_STATUS_TONE } from './plan-view-data.ts'

const STATE_MARK: Readonly<Record<DemoTopicRow['state'], { readonly label: string; readonly tone: ChipTone }>> = {
  running: { label: '运行中', tone: 'ok' },
  idle: { label: '空闲', tone: 'neutral' },
  blocked: { label: '受阻', tone: 'danger' },
}

/** 当前任务号与标题；空闲时只写「空闲」。 */
function taskText(row: DemoTopicRow): string {
  if (row.taskId === null) return '空闲'
  return row.taskTitle === null ? row.taskId : `${row.taskId} ${row.taskTitle}`
}

export interface TopicListProps {
  readonly items: readonly DemoTopicRow[]
}

export function TopicList({ items }: TopicListProps): ReactElement {
  return (
    <section className="cwl-topics" aria-label="主题" data-testid="topic-list">
      <h2 className="cwl-topics-h">
        主题 <span className="cwl-topics-count">{items.length}</span>
      </h2>
      <ul className="cwl-topic-list">
        {items.map((row) => {
          const state = STATE_MARK[row.state]
          return (
            <li key={row.topicId} className="cwl-topic-row" data-testid={`topic-row-${row.topicId}`}>
              <span className="cwl-topic-title" title={row.title}>{row.title}</span>
              <span className="cwl-topic-task" data-testid={`topic-task-${row.topicId}`}>{taskText(row)}</span>
              <Chip className="cwl-chip" tone={state.tone} testId={`topic-state-${row.topicId}`}>{state.label}</Chip>
              <span className="cwl-topic-context" data-testid={`topic-context-${row.topicId}`}>{row.contextK}k</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------------------
// P7 Live 主题页（按设计稿 Artboard 02 分组：阻塞 / 运行中 / 排队 / 已解决）
// ---------------------------------------------------------------------------

type TopicBucket = 'blocked' | 'running' | 'queued' | 'done'

const BUCKET_META: ReadonlyArray<{ readonly id: TopicBucket; readonly label: string; readonly tone: ChipTone }> = [
  { id: 'blocked', label: '阻塞', tone: 'danger' },
  { id: 'running', label: '运行中', tone: 'ok' },
  { id: 'queued', label: '排队', tone: 'neutral' },
  { id: 'done', label: '已解决', tone: 'ok' },
]

const ATTENTION_STATUSES = new Set<TaskStatus>(['blocked', 'suspect', 'replanning'])
const RUNNING_STATUSES = new Set<TaskStatus>(['reserved', 'dispatched', 'running', 'reported', 'in_review', 'merge_ready'])

interface LiveTopicEntry {
  readonly feature: Feature
  readonly bucket: TopicBucket
  readonly focusTask: Task | null
  readonly doneCount: number
  readonly totalCount: number
  readonly pendingInbox: readonly InboxItem[]
  readonly activeMinutes: number | null
}

function classifyTopic(
  feature: Feature,
  tasks: readonly Task[],
  inboxByTask: ReadonlyMap<string, readonly InboxItem[]>,
  now: IsoTime,
  projection: Projection,
): LiveTopicEntry {
  const pendingInbox: InboxItem[] = []
  for (const task of tasks) {
    const items = inboxByTask.get(task.taskId)
    if (items !== undefined) pendingInbox.push(...items)
  }
  const doneCount = tasks.filter((t) => t.status === 'done').length
  const totalCount = tasks.length
  const attentionTask = tasks.find((t) => ATTENTION_STATUSES.has(t.status)) ?? null
  const runningTask = tasks.find((t) => RUNNING_STATUSES.has(t.status)) ?? null
  const queuedTask = tasks.find((t) => t.status === 'ready' || t.status === 'pending') ?? null

  let bucket: TopicBucket
  let focusTask: Task | null
  if (attentionTask !== null || (pendingInbox.length > 0 && runningTask === null)) {
    bucket = 'blocked'
    focusTask = attentionTask ?? tasks.find((t) => (inboxByTask.get(t.taskId)?.length ?? 0) > 0) ?? tasks[0] ?? null
  } else if (runningTask !== null) {
    bucket = 'running'
    focusTask = runningTask
  } else if (queuedTask !== null) {
    bucket = 'queued'
    focusTask = queuedTask
  } else {
    bucket = 'done'
    focusTask = tasks[tasks.length - 1] ?? null
  }

  let activeMinutes: number | null = null
  if (focusTask !== null) {
    const nowMs = Date.parse(now)
    let sum = 0
    let hasDispatched = false
    for (const assignment of projection.assignments.values()) {
      if (assignment.taskId !== focusTask.taskId || assignment.dispatchedAt === null) continue
      hasDispatched = true
      const endMs = assignment.releasedAt === null ? nowMs : Date.parse(assignment.releasedAt)
      sum += Math.max(0, (endMs - Date.parse(assignment.dispatchedAt)) / 60_000)
    }
    if (hasDispatched) activeMinutes = sum
  }

  return { feature, bucket, focusTask, doneCount, totalCount, pendingInbox, activeMinutes }
}

export interface LiveTopicListProps {
  readonly projection: Projection
  readonly planId: string
  readonly now: IsoTime
  readonly emptyText: string
  readonly onSelectTask?: (taskId: string) => void
  readonly onFocusInbox?: (itemId: string) => void
}

export function LiveTopicList({
  projection,
  planId,
  now,
  emptyText,
  onSelectTask,
  onFocusInbox,
}: LiveTopicListProps): ReactElement {
  const [doneOpen, setDoneOpen] = useState(false)

  const entries = useMemo(() => {
    const features = [...projection.features.values()].filter((f) => f.planId === planId)
    const tasksByFeature = new Map<string, Task[]>()
    for (const task of projection.tasks.values()) {
      if (task.planId !== planId) continue
      const list = tasksByFeature.get(task.featureId) ?? []
      list.push(task)
      tasksByFeature.set(task.featureId, list)
    }
    const inboxByTask = new Map<string, InboxItem[]>()
    for (const item of projection.inbox.values()) {
      if (item.resolvedAt !== null || item.taskId === null) continue
      const list = inboxByTask.get(item.taskId) ?? []
      list.push(item)
      inboxByTask.set(item.taskId, list)
    }
    return features.map((feature) =>
      classifyTopic(feature, tasksByFeature.get(feature.featureId) ?? [], inboxByTask, now, projection),
    )
  }, [projection, planId, now])

  if (entries.length === 0) {
    return (
      <EmptyState className="cwl-empty" role="status" testId="panel-empty">
        {emptyText}
      </EmptyState>
    )
  }

  return (
    <section className="cwl-topics cwl-topics-live" aria-label="主题" data-testid="topic-list">
      <h2 className="cwl-topics-h">
        主题 <span className="cwl-topics-count">{entries.length}</span>
      </h2>
      {BUCKET_META.map((meta) => {
        const group = entries.filter((e) => e.bucket === meta.id)
        if (group.length === 0) return null
        const collapsible = meta.id === 'done'
        const expanded = !collapsible || doneOpen
        return (
          <div className="cwl-topic-group" key={meta.id} data-testid={`topic-group-${meta.id}`}>
            {collapsible ? (
              <Button
                variant="ghost"
                className="cwl-btn cwl-topic-group-toggle"
                testId="topic-group-done-toggle"
                ariaExpanded={expanded}
                onClick={() => setDoneOpen((open) => !open)}
              >
                <span className="cwl-topic-dot" data-tone={meta.tone} aria-hidden="true" />
                <span>{meta.label}</span>
                <span className="cwl-topics-count">{group.length}</span>
                <span className="cwl-topic-chevron" aria-hidden="true">{expanded ? '▾' : '›'}</span>
              </Button>
            ) : (
              <div className="cwl-topic-group-h">
                <span className="cwl-topic-dot" data-tone={meta.tone} aria-hidden="true" />
                <span>{meta.label}</span>
                <span className="cwl-topics-count">{group.length}</span>
              </div>
            )}
            {expanded ? (
              <ul className="cwl-topic-list">
                {group.map((entry) => {
                  const task = entry.focusTask
                  const firstInbox = entry.pendingInbox[0] ?? null
                  return (
                    <li
                      key={entry.feature.featureId}
                      className="cwl-topic-card"
                      data-testid={`topic-row-${entry.feature.featureId}`}
                      onClick={() => {
                        if (task !== null) onSelectTask?.(task.taskId)
                      }}
                    >
                      <div className="cwl-topic-card-top">
                        <span className="cwl-topic-title" title={entry.feature.title}>
                          {entry.feature.title}
                        </span>
                        {task !== null ? (
                          <span className="cwl-topic-task-id" data-testid={`topic-task-${entry.feature.featureId}`}>
                            {task.taskId}
                          </span>
                        ) : null}
                        {task !== null ? (
                          <Chip
                            className="cwl-chip"
                            tone={TASK_STATUS_TONE[task.status]}
                            testId={`topic-state-${entry.feature.featureId}`}
                          >
                            {TASK_STATUS_LABEL[task.status]}
                          </Chip>
                        ) : null}
                        {firstInbox !== null && onFocusInbox !== undefined ? (
                          <Button
                            variant="ghost"
                            className="cwl-btn cwl-topic-inbox-btn"
                            testId={`topic-inbox-${entry.feature.featureId}`}
                            onClick={(event) => {
                              event.stopPropagation()
                              onFocusInbox(firstInbox.itemId)
                            }}
                          >
                            待审 {entry.pendingInbox.length}
                          </Button>
                        ) : null}
                      </div>
                      <div className="cwl-topic-card-sub">
                        <span className="cwl-topic-summary" title={task?.title}>
                          {task === null ? '暂无任务' : task.title}
                        </span>
                        <span className="cwl-topic-meta">
                          完成 {entry.doneCount}/{entry.totalCount}
                          {entry.activeMinutes === null ? '' : ` · ${formatMinutes(entry.activeMinutes)}`}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </div>
        )
      })}
    </section>
  )
}
