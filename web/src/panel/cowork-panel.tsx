/**
 * Cowork 面板路由（P0：空壳；P2：live 计划的收件箱来自浏览器内投影）。
 * 标签顺序按界面决定：计划（默认）、主题、工作项、项目记忆、活动。
 * 只拼共享控件（web/src/shared/ui），颜色只用 --cwk-*，字重 ≤ 500，圆角只用 4/8/12/16/20/28。
 */
import { useEffect, useState, useSyncExternalStore, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { DecisionRecord, NotificationsView } from '../../../src/protocol/index.ts'
import { DEFAULT_RUN_PARAMS, type ProjectMemoryView } from '../../../src/protocol/index.ts'
import { effectiveRunParams, projectRunParamsDefaults, type Projection, type RunParamChange } from '../../../src/core/index.ts'
import { coworkPanelNavigation, mainAreaNavigation, openWorkItem, type HostContext, type SimulatedEventStream } from '../host/host-sim.ts'
import type { PanelDemo } from './demo.ts'
import { Inbox } from './inbox.tsx'
import { pickPlan, useLivePanel, type LiveCore } from './live.ts'
import { PlanObserveBar } from './plan-observe-bar.tsx'
import { formatClock, planViewData } from './plan-view-data.ts'
import { PlanViews } from './plan-views.tsx'
import { ProjectMemory } from './project-memory.tsx'
import { RunParamsCard } from './run-params.tsx'
import { LiveTopicList, TopicList } from './topic-list.tsx'
import { WorkItemList } from './work-item-list.tsx'
import { ActivityStream } from './activity-stream.tsx'

export const PANEL_TABS = [
  { id: 'plan', label: '计划', empty: '还没有计划。在主会话里描述目标，或导入一份外部计划。' },
  { id: 'topics', label: '主题', empty: '还没有主题。' },
  { id: 'work-items', label: '工作项', empty: '还没有工作项。主题产出文档、图表或画布后，会出现在这里。' },
  { id: 'memory', label: '项目记忆', empty: '项目记忆为空。' },
  { id: 'activity', label: '活动', empty: '还没有活动。' },
] as const
export type PanelTabId = (typeof PANEL_TABS)[number]['id']

/** 右侧栏切到别的标签再切回来时面板会重新挂载：记住上次的内部标签（宿主里由插件自己存）。 */
let rememberedTab: PanelTabId = 'plan'

export function CoworkPanel({
  context,
  stream,
  demo = null,
  live = null,
}: {
  readonly context: HostContext
  readonly stream: SimulatedEventStream
  /** 演示数据（?demo=p1 / p2）；没有时面板是空壳。 */
  readonly demo?: PanelDemo | null
  /** ?demo=live：浏览器里的内存核心；计划页从它的本地投影渲染。 */
  readonly live?: LiveCore | null
}): ReactElement {
  const [active, setActiveState] = useState<PanelTabId>(rememberedTab)
  const [runParamsSignal, setRunParamsSignal] = useState(0)
  const setActive = (id: PanelTabId): void => {
    rememberedTab = id
    setActiveState(id)
  }
  const liveState = useLivePanel(stream, live)
  const [notifications, setNotifications] = useState<NotificationsView | null>(null)
  useEffect(() => {
    if (live === null || !liveState.loaded) {
      setNotifications(null)
      return undefined
    }
    let alive = true
    void live.notifications().then(
      (view) => {
        if (alive) setNotifications(view)
      },
      () => {
        if (alive) setNotifications(null)
      },
    )
    return () => {
      alive = false
    }
  }, [live, liveState.loaded, liveState.projection.seq])
  const livePlan = liveState.loaded ? pickPlan(liveState.projection) : null
  const livePlanView = live !== null && livePlan !== null
    ? planViewData(
      liveState.projection,
      livePlan.planId,
      live.now(),
      liveState.projection.suspensions,
      liveState.runtime,
      liveState.timeline,
    )
    : null
  const [focusTask, setFocusTask] = useState<{ readonly taskId: string; readonly nonce: number }>({
    taskId: '',
    nonce: 0,
  })
  /** 项目记忆的「打开运行参数」：切到计划页，并让 RunParamsCard 打开编辑弹窗。 */
  const [runParamsOpen, setRunParamsOpen] = useState(0)
  const focusInboxItem = (itemId: string): void => {
    setActive('plan')
    window.setTimeout(() => {
      const row = document.querySelector(`[data-testid="inbox-row-${CSS.escape(itemId)}"]`)
      if (!(row instanceof HTMLElement)) return
      row.scrollIntoView({ block: 'center' })
      if (row.getAttribute('aria-expanded') !== 'true') row.click()
    }, 50)
  }
  const focusPlanTask = (taskId: string): void => {
    setActive('plan')
    setFocusTask((prev) => ({ taskId, nonce: prev.nonce + 1 }))
  }
  const openSession = (sessionId: string): void => {
    const topic = liveState.runtime?.topics.find((candidate) => candidate.sessionId === sessionId)
    const featureId = topic?.featureIds[0]
    setActive('topics')
    if (featureId === undefined) return
    window.setTimeout(() => {
      const row = document.querySelector(`[data-testid="topic-row-${CSS.escape(featureId)}"]`)
      if (row instanceof HTMLElement) row.scrollIntoView({ block: 'center' })
    }, 50)
  }
  const tab = PANEL_TABS.find((t) => t.id === active) ?? PANEL_TABS[0]
  const request = useSyncExternalStore(coworkPanelNavigation.subscribe, coworkPanelNavigation.getSnapshot)
  useEffect(() => {
    if (request.nonce === 0) return undefined
    const target = PANEL_TABS.find((entry) => entry.id === request.tab)
    if (target !== undefined) setActive(target.id)
    if (request.focusTaskId !== null) {
      setFocusTask({ taskId: request.focusTaskId, nonce: request.nonce })
    }
    if (request.focusInboxItemId === null) return undefined
    const itemId = request.focusInboxItemId
    const timer = window.setTimeout(() => {
      const row = document.querySelector(`[data-testid="inbox-row-${CSS.escape(itemId)}"]`)
      if (!(row instanceof HTMLElement)) return
      row.scrollIntoView({ block: 'center' })
      if (row.getAttribute('aria-expanded') !== 'true') row.click()
    }, 50)
    return () => window.clearTimeout(timer)
  }, [request])
  // live 的计划页、主题页、项目记忆、工作项、活动流有真实投影时不再显示通用空状态；演示数据保持现行基线。
  const emptyHidden = (tab.id === 'plan' && live !== null)
    || (tab.id === 'work-items' && live !== null)
    || (tab.id === 'activity' && live !== null)
    || (tab.id === 'topics' && (demo !== null || (live !== null && livePlan !== null)))
    || (tab.id === 'memory' && live !== null)
  // 计划页页头（运行总览画板）：项目、运行状态与并发；其他标签保留自己的板式。
  const panelDefaults = projectRunParamsDefaults(liveState.projection.projectRunParams)
  const panelMaxActive = livePlan === null
    ? DEFAULT_RUN_PARAMS.maxActiveTopics
    : effectiveRunParams(panelDefaults, livePlan).params.maxActiveTopics
  const runInFlight = liveState.runtime?.health.normal ?? 0
  const runState = livePlan?.status === 'paused' ? '已暂停' : '运行中'
  const showStatus = tab.id === 'plan' && live !== null && liveState.loaded && livePlan !== null
  return (
    <section
      className="cwk-root cwl-panel"
      data-testid="cowork-panel"
      data-projection-seq={liveState.loaded ? liveState.projection.seq : undefined}
      data-now={live !== null && liveState.loaded ? live.now() : undefined}
      aria-label="Cowork"
    >
      {showStatus ? (
        <div className="cwl-panel-status" data-testid="panel-status">
          <h2 className="cwl-panel-heading">Cowork</h2>
          <span className="cwl-panel-project">{context.projectName}</span>
          <span className="cwl-panel-run" data-testid="panel-run-state">
            <span className="cwl-panel-run-dot" aria-hidden="true" />
            {runState} · {runInFlight}/{panelMaxActive} 并发
          </span>
          <button
            type="button"
            className="cwl-panel-icon"
            data-testid="panel-run-params"
            aria-label="运行参数"
            title="运行参数"
            onClick={() => setRunParamsSignal((value) => value + 1)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="17" r="2" />
            </svg>
          </button>
        </div>
      ) : null}
      <div className="cwl-panel-tabs" role="tablist" aria-label="Cowork 视图">
        {PANEL_TABS.map((t) => (
          <Button
            key={t.id}
            role="tab"
            className="cwl-panel-tab"
            variant="ghost"
            testId={`panel-tab-${t.id}`}
            ariaSelected={t.id === active}
            ariaControls={`cwl-panel-${t.id}`}
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>
      <div className="cwl-panel-body" id={`cwl-panel-${tab.id}`} role="tabpanel" data-testid={`panel-body-${tab.id}`}>
        {tab.id === 'plan' && live !== null && livePlan !== null ? (() => {
          const allInbox = [...liveState.projection.inbox.values()]
          const pendingInboxCount = allInbox.filter((item) => item.resolvedAt === null).length
          const defaults = projectRunParamsDefaults(liveState.projection.projectRunParams)
          const utcOffset = effectiveRunParams(defaults, livePlan).params.utcOffsetMinutes
          return (
            <div className="cwl-plan-layout" data-testid="plan-layout">
              <div className="cwl-plan-layout-main">
                {livePlanView === null ? null : (
                  <>
                    <PlanViews
                      data={livePlanView}
                      focusTaskId={focusTask.nonce > 0 ? focusTask.taskId : null}
                      focusNonce={focusTask.nonce}
                      onFocusInbox={focusInboxItem}
                      onResolveInbox={(itemId, actionId) => {
                        void live.resolveInbox(itemId, actionId, '').catch((error: unknown) => {
                          console.error('补丁操作失败', error)
                        })
                      }}
                    />
                    <PlanObserveBar
                      data={livePlanView}
                      projectDefaults={defaults}
                      pendingInboxCount={pendingInboxCount}
                      runtime={liveState.runtime}
                    />
                  </>
                )}
                <RunParamsCard
                  plan={livePlan}
                  defaults={defaults}
                  openRequest={runParamsOpen}
                  onOpenRequestHandled={() => setRunParamsOpen(0)}
                  onSave={(patch) => live.setRunParams(livePlan.planId, patch)}
                  onSaveDefaults={(patch) => live.setProjectRunParams(patch)}
                  openSignal={runParamsSignal}
                  summaryOnly
                />
              </div>
              <aside className="cwl-plan-layout-side" aria-label="收件箱与通知">
                <Inbox
                  items={allInbox}
                  now={live.now()}
                  notifications={notifications ?? undefined}
                  onResolve={(itemId, actionId, note) => live.resolveInbox(itemId, actionId, note)}
                  onOpenSession={openSession}
                  onSelectTask={focusPlanTask}
                />
                <PlanNotifications
                  live={live}
                  seq={liveState.projection.seq}
                  utcOffsetMinutes={utcOffset}
                  onOpenAll={() => setActive('activity')}
                  onSelectTask={focusPlanTask}
                />
              </aside>
            </div>
          )
        })() : null}
        {tab.id === 'plan' && demo !== null ? <Inbox items={demo.inbox} /> : null}
        {tab.id === 'memory' && live !== null && liveState.loaded ? (
          <LiveProjectMemory
            live={live}
            projection={liveState.projection}
            emptyText={tab.empty}
            utcOffsetMinutes={livePlan === null
              ? DEFAULT_RUN_PARAMS.utcOffsetMinutes
              : effectiveRunParams(
                projectRunParamsDefaults(liveState.projection.projectRunParams),
                livePlan,
              ).params.utcOffsetMinutes}
            onOpenRunParams={() => {
              setActive('plan')
              setRunParamsOpen((value) => value + 1)
            }}
            onOpenMasterSession={() => mainAreaNavigation.open('chat')}
          />
        ) : null}
        {tab.id === 'work-items' && live !== null ? (
          <WorkItemList live={live} projection={liveState.projection} emptyText={tab.empty} />
        ) : null}
        {tab.id === 'activity' && live !== null ? (
          <ActivityStream live={live} seq={liveState.projection.seq} emptyText={tab.empty} />
        ) : null}
        {tab.id === 'topics' && live !== null && livePlan !== null ? (
          <LiveTopicList
            projection={liveState.projection}
            runtime={liveState.runtime}
            planId={livePlan.planId}
            now={live.now()}
            live={live}
            emptyText={tab.empty}
            onSelectTask={focusPlanTask}
            onFocusInbox={focusInboxItem}
          />
        ) : null}
        {tab.id === 'topics' && demo !== null ? <TopicList items={demo.topics} /> : null}
        {/* 主题页有演示数据时列表替换空状态；计划页 live 有投影时不再显示空状态。 */}
        {emptyHidden ? null : (
          <EmptyState className="cwl-empty" role="status" testId="panel-empty">
            {tab.empty}
          </EmptyState>
        )}
      </div>
    </section>
  )
}

/** 计划页右下「通知」区（Main 画板）：未读提示，最新 3 条；点击跳活动页或选中任务。 */
function PlanNotifications({
  live,
  seq,
  utcOffsetMinutes = DEFAULT_RUN_PARAMS.utcOffsetMinutes,
  onOpenAll,
  onSelectTask,
}: {
  readonly live: LiveCore
  readonly seq: number
  readonly utcOffsetMinutes?: number
  readonly onOpenAll: () => void
  readonly onSelectTask: (taskId: string) => void
}): ReactElement | null {
  const [view, setView] = useState<NotificationsView | null>(null)
  useEffect(() => {
    let alive = true
    void live.notifications().then(
      (loaded) => {
        if (alive) setView(loaded)
      },
      () => {
        if (alive) setView(null)
      },
    )
    return () => {
      alive = false
    }
  }, [live, seq])

  const entries = view?.entries ?? []
  if (entries.length === 0) return null
  const unread = entries.filter((entry) => entry.unread)
  const recent = (unread.length > 0 ? unread : entries).slice(0, 3)
  const openEntry = (taskId: string | null): void => {
    if (taskId !== null) {
      onSelectTask(taskId)
      return
    }
    onOpenAll()
  }

  return (
    <section className="cwl-notif" data-testid="plan-notifications" aria-label="通知">
      <button type="button" className="cwl-notif-head" data-testid="plan-notifications-all" onClick={onOpenAll}>
        <span>通知 {view?.unread ?? unread.length}</span>
        <span aria-hidden="true">›</span>
      </button>
      <ul className="cwl-notif-list">
        {recent.map((entry) => (
          <li key={entry.seq}>
            <button type="button" className="cwl-notif-item" onClick={() => openEntry(entry.taskId)}>
              <span className="cwl-notif-dot" data-category={entry.kind === 'merged' ? 'merge' : entry.kind === 'started' ? 'rule' : 'plan'} aria-hidden="true" />
              <span className="cwl-notif-text" title={entry.text}>{entry.text}</span>
              <span className="cwl-notif-time">· {formatClock(entry.at, utcOffsetMinutes)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** 项目记忆（live）：GET /memory 的视图 + 决策记录（P7）+ 运行参数变更记录（P7）。 */
function LiveProjectMemory({
  live,
  projection,
  emptyText,
  utcOffsetMinutes,
  onOpenRunParams,
  onOpenMasterSession,
}: {
  readonly live: LiveCore
  readonly projection: Projection
  readonly emptyText: string
  readonly utcOffsetMinutes: number
  readonly onOpenRunParams: () => void
  readonly onOpenMasterSession: () => void
}): ReactElement | null {
  const [memory, setMemory] = useState<ProjectMemoryView | null>(null)
  const [decisions, setDecisions] = useState<readonly DecisionRecord[]>([])
  const [changes, setChanges] = useState<readonly RunParamChange[]>([])
  useEffect(() => {
    let alive = true
    void live.memory().then(
      (loaded) => {
        if (alive) setMemory(loaded)
      },
      (reason: unknown) => console.error('项目记忆读取失败', reason),
    )
    void live.decisions().then(
      (loaded) => {
        if (alive) setDecisions(loaded)
      },
      (reason: unknown) => console.error('决策记录读取失败', reason),
    )
    void live.runParamChanges().then(
      (loaded) => {
        if (alive) setChanges(loaded)
      },
      (reason: unknown) => console.error('运行参数变更记录读取失败', reason),
    )
    return () => {
      alive = false
    }
  }, [live, projection.seq])
  if (memory === null) return null
  return (
    <ProjectMemory
      plans={[...projection.plans.values()]}
      memory={memory}
      emptyText={emptyText}
      decisions={decisions}
      runParamChanges={changes}
      utcOffsetMinutes={utcOffsetMinutes}
      onOpenRunParams={onOpenRunParams}
      onOpenMasterSession={onOpenMasterSession}
      onAddRule={async (text) => {
        const result = await live.memoryCommands.addPolicy({ text })
        return result.ok
      }}
      onOpenDecision={(record) => {
        void live.workItem(record.workItemId).then((view) => {
          openWorkItem(record.workItemId, view?.item.title ?? record.title)
        })
      }}
    />
  )
}
