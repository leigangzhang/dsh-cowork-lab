/**
 * 主题列表（P1；P8 对齐设计稿 Topics.dc.html）：
 * - `?demo=p1`：`TopicList` 按行展示演示数据（保持原有基线与 e2e/topics.spec.ts）。
 * - `?demo=live` / `?demo=design`：`LiveTopicList` 从 RuntimeView 派生，左栏按「阻塞 / 运行中 / 排队 / 空闲 / 已解决」
 *   分组，右栏展示收件箱（复用 inbox.tsx 的审批、处理结果与错误文案；可点漏斗只筛单个主题，不打开会话；
 *   点行打开主题会话，没有会话时跳到计划里的对应任务）。
 *
 * 颜色只用 var(--cwk-*) / var(--cwl-*)；外观由 topic-list-styles.ts（live）与 kit-styles.ts（p1）决定。
 */
import { Fragment, useEffect, useMemo, useState, type ReactElement } from 'react'
import {
  DEFAULT_RUN_PARAMS,
  TOPIC_GROUPS,
  type InboxItem,
  type IsoTime,
  type RuntimeView,
  type Task,
  type TaskId,
  type TopicGroup,
  type TopicId,
  type TopicView,
} from '../../../src/protocol/index.ts'
import { effectiveRunParams, projectRunParamsDefaults, type Projection } from '../../../src/core/index.ts'
import { Chip, type ChipTone } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { DemoTopicRow } from './demo.ts'
import { actionLabel, inboxFirstLine, relativeTime, resolveErrorText, sortInbox } from './inbox.tsx'
import type { LiveCore } from './live.ts'
import { formatClock } from './plan-view-data.ts'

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
// P8 Live 主题页（对齐设计稿 Topics.dc.html：左栏主题分组 + 右栏收件箱筛选）
// ---------------------------------------------------------------------------

const GROUP_LABEL: Readonly<Record<TopicGroup, string>> = {
  blocked: '阻塞',
  running: '运行中',
  queued: '排队',
  idle: '空闲',
  resolved: '已解决',
}

function formatElapsed(since: IsoTime | null, now: IsoTime): string {
  if (since === null) return '—'
  if (!Number.isFinite(Date.parse(now) - Date.parse(since))) return '—'
  return relativeTime(since, now)
}

function fallbackTopicsFromProjection(projection: Projection, planId: string): readonly TopicView[] {
  const tasksByFeature = new Map<string, Task[]>()
  for (const task of projection.tasks.values()) {
    if (task.planId !== planId) continue
    const list = tasksByFeature.get(task.featureId) ?? []
    list.push(task)
    tasksByFeature.set(task.featureId, list)
  }
  const rows: TopicView[] = []
  for (const feature of projection.features.values()) {
    if (feature.planId !== planId) continue
    const tasks = tasksByFeature.get(feature.featureId) ?? []
    const blocked = tasks.find((t) => t.status === 'blocked')
    const suspect = tasks.find((t) => t.status === 'suspect')
    const running = tasks.find((t) => t.status === 'running' || t.status === 'dispatched' || t.status === 'in_review' || t.status === 'merge_ready' || t.status === 'reported')
    const queued = tasks.find((t) => t.status === 'ready' || t.status === 'pending')
    const focus = blocked ?? suspect ?? running ?? queued ?? tasks.at(-1) ?? null
    let group: TopicGroup = 'resolved'
    if (blocked !== undefined) group = 'blocked'
    else if (suspect !== undefined || running !== undefined) group = 'running'
    else if (queued !== undefined) group = 'queued'
    rows.push({
      topicId: feature.topicId ?? feature.featureId,
      title: feature.title,
      sessionId: null,
      sessionState: suspect !== undefined ? 'unresponsive' : running !== undefined ? 'running' : 'none',
      sessionStateSince: null,
      group,
      currentTaskId: focus?.taskId ?? null,
      featureIds: [feature.featureId],
      resumeCount: 0,
      summary: focus?.title ?? '',
      contextTokens: null,
      contextWindow: null,
      pendingInbox: 0,
      archived: false,
    })
  }
  return rows
}

function statusChipForTopic(
  topic: TopicView,
  currentTask: Task | undefined,
): { readonly label: string; readonly tone: 'danger' | 'warn' } | null {
  if (topic.group === 'blocked') return { label: '待审核', tone: 'danger' }
  if (topic.sessionState === 'unresponsive' || currentTask?.status === 'suspect') return { label: '无响应', tone: 'warn' }
  if (topic.sessionState === 'awaiting_approval') return { label: '审批挂起', tone: 'warn' }
  return null
}

function stateSinceForTopic(
  topic: TopicView,
  currentTask: Task | undefined,
  projection: Projection,
): IsoTime | null {
  if (currentTask?.status === 'suspect' && topic.sessionState === 'awaiting_approval') {
    let earliestAlertAt: IsoTime | null = null
    for (const item of projection.inbox.values()) {
      if (item.kind !== 'alert' || item.taskId !== currentTask.taskId) continue
      if (earliestAlertAt === null || Date.parse(item.createdAt) < Date.parse(earliestAlertAt)) {
        earliestAlertAt = item.createdAt
      }
    }
    if (earliestAlertAt !== null) return earliestAlertAt
  }
  return topic.sessionStateSince
}

function subtitleForTopic(
  topic: TopicView,
  currentTask: Task | undefined,
  since: IsoTime | null,
  now: IsoTime,
): string {
  if (currentTask?.status === 'suspect') {
    const elapsed = formatElapsed(since, now)
    const base = elapsed === '—' ? '空闲未上报' : `空闲 ${elapsed}未上报`
    return topic.sessionState === 'awaiting_approval' ? `${base} · 审批挂起` : base
  }
  if (topic.summary !== '') return topic.summary
  if (topic.group === 'queued' && topic.sessionId === null) {
    if (currentTask !== undefined && currentTask.dependsOn.length > 0) {
      return `等 ${currentTask.dependsOn.join('、')} 合并后由调度器开工，会话尚未创建`
    }
    return '等前置任务合并后由调度器开工，会话尚未创建'
  }
  return currentTask?.title ?? ''
}

/** 条目对应的主题会话：先认条目自带的会话，再按任务所属 Feature 找主题。 */
function sessionTopicOf(
  item: InboxItem,
  topics: readonly TopicView[],
  projection: Projection,
): { readonly sessionId: string; readonly title: string } | null {
  const featureId = item.taskId === null ? undefined : projection.tasks.get(item.taskId)?.featureId
  const topic = topics.find((candidate) => item.sessionId != null && candidate.sessionId === item.sessionId)
    ?? topics.find((candidate) => featureId !== undefined && candidate.featureIds.includes(featureId))
  const sessionId = item.sessionId ?? topic?.sessionId ?? null
  return sessionId === null ? null : { sessionId, title: topic?.title ?? item.title }
}

function inboxBelongsToTopic(
  item: InboxItem,
  topic: TopicView,
  taskIdsOfTopic: ReadonlySet<TaskId>,
): boolean {
  if (item.taskId !== null && taskIdsOfTopic.has(item.taskId)) return true
  if (topic.currentTaskId !== null && item.taskId === topic.currentTaskId) return true
  if (topic.sessionId !== null && item.sessionId === topic.sessionId) return true
  return false
}

export interface LiveTopicListProps {
  readonly projection: Projection
  readonly runtime?: RuntimeView | null
  readonly planId: string
  readonly now: IsoTime
  readonly live?: LiveCore | null
  readonly emptyText: string
  readonly onSelectTask?: (taskId: string) => void
  readonly onOpenSession?: (sessionId: string, title: string) => void
}

export function LiveTopicList({
  projection,
  runtime = null,
  planId,
  now,
  live = null,
  emptyText,
  onSelectTask,
  onOpenSession,
}: LiveTopicListProps): ReactElement {
  const [doneOpen, setDoneOpen] = useState(false)
  const [selectedTopicId, setSelectedTopicId] = useState<TopicId | null>(null)
  const [menuTopicId, setMenuTopicId] = useState<TopicId | null>(null)
  const [expandedInboxId, setExpandedInboxId] = useState<string | null>(null)
  const [progressCounts, setProgressCounts] = useState<ReadonlyMap<TaskId, number>>(() => new Map())
  const [resolveError, setResolveError] = useState<string | null>(null)
  const [busyItemId, setBusyItemId] = useState<string | null>(null)

  useEffect(() => {
    if (live?.progressCounts === undefined) return undefined
    let alive = true
    void live.progressCounts().then(
      (counts) => {
        if (alive) setProgressCounts(counts)
      },
      () => {
        if (alive) setProgressCounts(new Map())
      },
    )
    return () => {
      alive = false
    }
  }, [live, projection.seq])

  const topics = useMemo(() => {
    if (runtime !== null && runtime.topics.length > 0) return runtime.topics
    return fallbackTopicsFromProjection(projection, planId)
  }, [runtime, projection, planId])

  const utcOffset = useMemo(() => {
    const plan = projection.plans.get(planId)
    const defaults = projectRunParamsDefaults(projection.projectRunParams)
    return plan === undefined ? DEFAULT_RUN_PARAMS.utcOffsetMinutes : effectiveRunParams(defaults, plan).params.utcOffsetMinutes
  }, [projection, planId])

  const selectedTopic = useMemo(
    () => (selectedTopicId === null ? null : topics.find((t) => t.topicId === selectedTopicId) ?? null),
    [topics, selectedTopicId],
  )

  const selectedTaskIds = useMemo(() => {
    const ids = new Set<TaskId>()
    if (selectedTopic === null) return ids
    const featureSet = new Set(selectedTopic.featureIds)
    for (const task of projection.tasks.values()) {
      if (featureSet.has(task.featureId)) ids.add(task.taskId)
    }
    if (selectedTopic.currentTaskId !== null) ids.add(selectedTopic.currentTaskId)
    return ids
  }, [projection.tasks, selectedTopic])

  const { pendingInbox, resolvedInbox } = useMemo(() => {
    const all = [...projection.inbox.values()]
    const scoped = selectedTopic === null
      ? all
      : all.filter((item) => inboxBelongsToTopic(item, selectedTopic, selectedTaskIds))
    return {
      pendingInbox: sortInbox(scoped.filter((item) => item.resolvedAt === null)),
      resolvedInbox: scoped
        .filter((item) => item.resolvedAt !== null && item.resolution !== undefined && item.resolution.actionId !== 'open')
        .sort((a, b) => Date.parse(b.resolvedAt ?? b.createdAt) - Date.parse(a.resolvedAt ?? a.createdAt)),
    }
  }, [projection.inbox, selectedTopic, selectedTaskIds])

  const quietLines = useMemo(() => {
    if (selectedTopic === null) return [] as readonly string[]
    const lines: string[] = []
    const assignments = [...projection.assignments.values()]
      .filter((a) => a.topicId === selectedTopic.topicId || selectedTaskIds.has(a.taskId))
      .filter((a) => a.dispatchedAt !== null)
      .sort((a, b) => Date.parse(b.dispatchedAt!) - Date.parse(a.dispatchedAt!))
    const latestAssign = assignments[0]
    if (latestAssign !== undefined && latestAssign.dispatchedAt !== null) {
      lines.push(`分配 · 开工 ${latestAssign.taskId} · ${formatClock(latestAssign.dispatchedAt, utcOffset)}`)
    }
    let progressTotal = 0
    for (const taskId of selectedTaskIds) {
      progressTotal += progressCounts.get(taskId) ?? 0
    }
    if (progressTotal > 0) {
      lines.push(`进度 · 上报 ${progressTotal} 次，已静默更新`)
    }
    return lines
  }, [selectedTopic, projection.assignments, selectedTaskIds, progressCounts, utcOffset])

  if (topics.length === 0) {
    return (
      <EmptyState className="cwl-empty" role="status" testId="panel-empty">
        {emptyText}
      </EmptyState>
    )
  }

  const activeCount = topics.filter((t) => t.group !== 'resolved').length
  const effectiveExpandedId = expandedInboxId !== null && pendingInbox.some((i) => i.itemId === expandedInboxId)
    ? expandedInboxId
    : pendingInbox[0]?.itemId ?? null

  const runInboxAction = (item: InboxItem, actionId: string): void => {
    if (live === null || busyItemId !== null) return
    setBusyItemId(item.itemId)
    setResolveError(null)
    void live.resolveInbox(item.itemId, actionId, '').then(
      () => {
        setBusyItemId(null)
      },
      (reason: unknown) => {
        setResolveError(resolveErrorText(reason))
        setBusyItemId(null)
      },
    )
  }

  return (
    <div className="cwl-topics-split">
      <section className="cwl-topics-pane" aria-label="主题" data-testid="topic-list">
        <h1 className="cwl-topics-live-h">
          主题 <span className="cwl-topics-live-count">{activeCount}</span>
        </h1>
        {TOPIC_GROUPS.map((groupId) => {
          const group = topics.filter((t) => t.group === groupId)
          if (group.length === 0) return null
          const collapsible = groupId === 'resolved'
          const expanded = !collapsible || doneOpen
          return (
            <div className="cwl-topic-grp-wrap" key={groupId} data-testid={`topic-group-${groupId}`}>
              {collapsible ? (
                <button
                  type="button"
                  className="cwl-topic-grp-toggle"
                  data-testid="topic-group-done-toggle"
                  aria-expanded={expanded}
                  onClick={() => setDoneOpen((open) => !open)}
                >
                  <span>{GROUP_LABEL[groupId]} {group.length} {expanded ? '▾' : '›'}</span>
                  <span />
                </button>
              ) : (
                <div className="cwl-topic-grp">
                  <span>{GROUP_LABEL[groupId]}</span>
                </div>
              )}
              {expanded ? (
                <ul className="cwl-topic-tr-list">
                  {group.map((topic) => {
                    const selected = selectedTopicId === topic.topicId
                    const currentTask = topic.currentTaskId === null ? undefined : projection.tasks.get(topic.currentTaskId)
                    const badge = statusChipForTopic(topic, currentTask)
                    const since = stateSinceForTopic(topic, currentTask, projection)
                    const subtitle = subtitleForTopic(topic, currentTask, since, now)
                    const pct = topic.contextTokens !== null && topic.contextWindow !== null && topic.contextWindow > 0
                      ? Math.min(100, Math.round((topic.contextTokens / topic.contextWindow) * 100))
                      : null
                    const meterActive = topic.group === 'running' && topic.sessionState === 'running'
                    const hasSession = topic.sessionId !== null
                    const menuOpen = menuTopicId === topic.topicId
                    return (
                      <li
                        key={topic.topicId}
                        className="cwl-topic-tr"
                        data-group={topic.group}
                        data-selected={selected ? 'true' : undefined}
                        data-testid={`topic-row-${topic.topicId}`}
                        onClick={() => {
                          setMenuTopicId(null)
                          if (topic.sessionId !== null) onOpenSession?.(topic.sessionId, topic.title)
                          else if (topic.currentTaskId !== null) onSelectTask?.(topic.currentTaskId)
                        }}
                      >
                        <span className="cwl-topic-tr-dot" data-group={topic.group} aria-hidden="true" />
                        <div className="cwl-topic-tr-main">
                          <div className="cwl-topic-tr-top">
                            <span className="cwl-topic-tr-title" title={topic.title}>{topic.title}</span>
                            {topic.currentTaskId !== null ? (
                              <span
                                className="cwl-topic-chip"
                                data-tone="neutral"
                                data-testid={`topic-task-${topic.topicId}`}
                              >
                                {topic.currentTaskId}
                              </span>
                            ) : null}
                            {topic.resumeCount > 0 ? (
                              <span className="cwl-topic-chip" data-tone="neutral">
                                续 {topic.resumeCount}
                              </span>
                            ) : null}
                            {badge !== null ? (
                              <span
                                className="cwl-topic-chip"
                                data-tone={badge.tone}
                                data-testid={`topic-state-${topic.topicId}`}
                              >
                                {badge.label}
                              </span>
                            ) : null}
                          </div>
                          {subtitle !== '' ? (
                            <div className="cwl-topic-tr-sub" title={subtitle}>{subtitle}</div>
                          ) : null}
                        </div>
                        {pct !== null ? (
                          <span className="cwl-topic-meter" aria-label={`上下文用量 ${pct}%`}>
                            <span
                              className="cwl-topic-meter-fill"
                              data-active={meterActive ? 'true' : undefined}
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                        ) : null}
                        <span className="cwl-topic-time">
                          {formatElapsed(since, now)}
                        </span>
                        {hasSession ? (
                          <>
                            <button
                              type="button"
                              className="cwl-topic-ib"
                              aria-label="只看此主题的收件箱"
                              aria-pressed={selected}
                              data-testid={`topic-filter-${topic.topicId}`}
                              onClick={(event) => {
                                event.stopPropagation()
                                setMenuTopicId(null)
                                setExpandedInboxId(null)
                                setResolveError(null)
                                setSelectedTopicId((prev) => (prev === topic.topicId ? null : topic.topicId))
                              }}
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M4 5h16l-6 8v5l-4 2v-7z" />
                              </svg>
                            </button>
                            <span className="cwl-topic-menu-wrap">
                              <button
                                type="button"
                                className="cwl-topic-ib"
                                aria-label="更多操作"
                                aria-expanded={menuOpen}
                                data-testid={`topic-more-${topic.topicId}`}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setMenuTopicId((prev) => (prev === topic.topicId ? null : topic.topicId))
                                }}
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                                  <circle cx="12" cy="5" r="1.6" />
                                  <circle cx="12" cy="12" r="1.6" />
                                  <circle cx="12" cy="19" r="1.6" />
                                </svg>
                              </button>
                              {menuOpen ? (
                                <div className="cwl-topic-menu-pop" role="menu">
                                  {topic.currentTaskId !== null ? (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      className="cwl-topic-menu-item"
                                      onClick={(event) => {
                                        event.stopPropagation()
                                        setMenuTopicId(null)
                                        onSelectTask?.(topic.currentTaskId!)
                                      }}
                                    >
                                      在计划中查看 {topic.currentTaskId}
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className="cwl-topic-menu-item"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      setMenuTopicId(null)
                                      setSelectedTopicId((prev) => (prev === topic.topicId ? null : topic.topicId))
                                    }}
                                  >
                                    {selected ? '清除收件箱筛选' : '只看此主题的收件箱'}
                                  </button>
                                </div>
                              ) : null}
                            </span>
                          </>
                        ) : (
                          <span className="cwl-topic-actions-spacer" aria-hidden="true" />
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </div>
          )
        })}
        <div className="cwl-topics-legend">
          <span>● 分组色点</span>
          <span>▬ 上下文用量</span>
          <span>漏斗：只筛收件箱，不打开会话</span>
          <span>点行：打开主题会话</span>
        </div>
      </section>

      <aside className="cwl-topics-inbox" aria-label="收件箱" data-testid="topics-inbox">
        <div className="cwl-topics-inbox-head">
          <span className="cwl-topics-inbox-h">收件箱</span>
          {selectedTopic !== null ? (
            <span className="cwl-topics-filter-chip" data-testid="topics-inbox-filter">
              {selectedTopic.title}
              <button
                type="button"
                className="cwl-topics-filter-clear"
                aria-label="清除筛选"
                data-testid="topics-inbox-clear-filter"
                onClick={() => {
                  setSelectedTopicId(null)
                  setExpandedInboxId(null)
                  setResolveError(null)
                }}
              >
                ✕
              </button>
            </span>
          ) : null}
          <span className="cwl-topics-inbox-count">{pendingInbox.length} 项</span>
        </div>

        {resolveError === null ? null : (
          <p className="cwl-inbox-error" role="alert" data-testid="topics-inbox-error">{resolveError}</p>
        )}

        {pendingInbox.length === 0 && resolvedInbox.length === 0 ? (
          <p className="cwl-topics-inbox-empty">没有待审核条目。</p>
        ) : null}

        {pendingInbox.map((item) => {
          const isAlert = item.kind === 'alert'
          const isApproval = item.kind === 'approval'
          const leadText = inboxFirstLine(item.body) || item.title
          const expanded = effectiveExpandedId === item.itemId
          const elapsed = formatElapsed(item.createdAt, now)
          const openSessionAction = item.actions.find((a) => a.actionId === 'open_session')
          const sessionTopic = sessionTopicOf(item, topics, projection)
          const buttonActions = [
            ...item.actions.filter((a) => a.actionId !== 'open_session' && !a.primary),
            ...item.actions.filter((a) => a.actionId !== 'open_session' && a.primary),
          ]
          return (
            <Fragment key={item.itemId}>
              <div className="cwl-topics-lead">
                <span className="cwl-topics-av" data-tone={isAlert ? 'warn' : undefined} aria-hidden="true">
                  {isAlert ? '看' : '题'}
                </span>
                <span>{leadText}</span>
              </div>
              {expanded ? (
                <div className="cwl-topics-card" data-testid={`topics-inbox-card-${item.itemId}`}>
                  <div className="cwl-topics-card-head">
                    <span className="cwl-topics-card-title">{item.title}</span>
                    <span className="cwl-topics-card-meta" data-tone={isApproval || isAlert ? 'warn' : undefined}>
                      {elapsed === '—' ? '' : `${isApproval ? '挂起 ' : ''}${elapsed}`}
                    </span>
                  </div>
                  {item.approval?.command !== undefined && item.approval.command !== null ? (
                    <code className="cwl-topics-card-code" data-testid={`topics-inbox-approval-${item.itemId}`}>
                      {item.approval.command}
                    </code>
                  ) : item.body !== '' && item.body !== leadText ? (
                    <div className="cwl-topics-card-body">{item.body}</div>
                  ) : null}
                  <div className="cwl-topics-card-acts">
                    {sessionTopic !== null || openSessionAction !== undefined ? (
                      <button
                        type="button"
                        className="cwl-topics-link"
                        disabled={busyItemId !== null}
                        onClick={() => {
                          if (sessionTopic !== null) onOpenSession?.(sessionTopic.sessionId, sessionTopic.title)
                          if (openSessionAction !== undefined) runInboxAction(item, openSessionAction.actionId)
                        }}
                      >
                        {openSessionAction?.label ?? '打开会话'}
                      </button>
                    ) : null}
                    <span className="cwl-topics-act-spacer" />
                    {buttonActions.map((action) => (
                      <button
                        key={action.actionId}
                        type="button"
                        disabled={busyItemId !== null}
                        className={action.primary ? 'cwl-topics-act-primary' : 'cwl-topics-act-secondary'}
                        data-testid={`topics-inbox-action-${item.itemId}-${action.actionId}`}
                        onClick={() => runInboxAction(item, action.actionId)}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="cwl-topics-card-collapsed"
                  data-testid={`topics-inbox-card-${item.itemId}`}
                  onClick={() => {
                    setExpandedInboxId(item.itemId)
                    setResolveError(null)
                  }}
                >
                  <span className="cwl-topics-card-title">{item.title}</span>
                  <span className="cwl-topics-card-expand">展开 ›</span>
                </button>
              )}
            </Fragment>
          )
        })}

        {selectedTopic !== null ? resolvedInbox.map((item) => {
          const res = item.resolution
          const replyText = res !== undefined && res.note !== null
            ? `✓ 你：${res.note}`
            : res !== undefined
              ? `✓ ${actionLabel(item, res)}`
              : '✓ 已处理'
          return (
            <Fragment key={item.itemId}>
              <div className="cwl-topics-lead">
                <span className="cwl-topics-av" aria-hidden="true">题</span>
                <span>{inboxFirstLine(item.body) || item.title}</span>
              </div>
              <div className="cwl-topics-reply-row">
                <span className="cwl-topics-reply-bubble" data-testid={`topics-inbox-resolution-${item.itemId}`}>
                  {replyText}{item.resolvedAt === null ? '' : ` · ${formatClock(item.resolvedAt, utcOffset)}`}
                </span>
              </div>
            </Fragment>
          )
        }) : null}

        {quietLines.length > 0 ? (
          <div className="cwl-topics-quiet">
            {quietLines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </div>
        ) : null}
      </aside>
    </div>
  )
}
