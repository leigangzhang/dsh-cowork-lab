/**
 * Cowork 面板路由（P0：空壳；P2：live 计划的收件箱来自浏览器内投影）。
 * 标签顺序按界面决定：计划（默认）、主题、工作项、项目记忆、活动。
 * 只拼共享控件（web/src/shared/ui），颜色只用 --cwk-*，字重 ≤ 500，圆角只用 4/8/12/16/20/28。
 */
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type ReactElement,
  type SetStateAction,
} from 'react'
import { Button } from '../shared/ui/button.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { DecisionRecord } from '../../../src/protocol/index.ts'
import { DEFAULT_RUN_PARAMS, type ProjectMemoryView } from '../../../src/protocol/index.ts'
import { effectiveRunParams, projectRunParamsDefaults, type Projection, type RunParamChange } from '../../../src/core/index.ts'
import { coworkPanelNavigation, mainAreaNavigation, openWorkItem, type HostContext, type SimulatedEventStream } from '../host/host-sim.ts'
import type { PanelDemo } from './demo.ts'
import { Inbox } from './inbox.tsx'
import { pickPlan, useLivePanel, type LiveCore } from './live.ts'
import { PlanObserveBar } from './plan-observe-bar.tsx'
import { planViewData } from './plan-view-data.ts'
import { PlanViews } from './plan-views.tsx'
import { ProjectMemory } from './project-memory.tsx'
import { RunParamsSettings } from './run-params.tsx'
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

interface FocusTask {
  readonly taskId: string
  readonly nonce: number
}

interface FocusInbox {
  readonly itemId: string
  readonly nonce: number
}

interface PanelNavigation {
  readonly active: PanelTabId
  readonly setActive: (id: PanelTabId) => void
  readonly tab: (typeof PANEL_TABS)[number]
  readonly focusTask: FocusTask
  readonly runParamsOpen: number
  readonly setRunParamsOpen: Dispatch<SetStateAction<number>>
  readonly focusInbox: FocusInbox | null
  readonly focusInboxItem: (itemId: string) => void
  readonly focusPlanTask: (taskId: string) => void
}

function nextFocusNonce(previous: FocusInbox | null): number {
  return previous === null ? 0 : previous.nonce
}

function applyPanelNavigation(
  request: ReturnType<typeof coworkPanelNavigation.getSnapshot>,
  setActive: (id: PanelTabId) => void,
  setFocusTask: Dispatch<SetStateAction<FocusTask>>,
  focusInboxItem: (itemId: string) => void,
): void {
  if (request.nonce === 0) return
  const target = PANEL_TABS.find((entry) => entry.id === request.tab)
  if (target !== undefined) setActive(target.id)
  if (request.focusTaskId !== null) {
    setFocusTask({ taskId: request.focusTaskId, nonce: request.nonce })
  }
  if (request.focusInboxItemId !== null) focusInboxItem(request.focusInboxItemId)
}

function usePanelNavigation(): PanelNavigation {
  const [active, setActiveState] = useState<PanelTabId>(rememberedTab)
  const setActive = (id: PanelTabId): void => {
    rememberedTab = id
    setActiveState(id)
  }
  const [focusTask, setFocusTask] = useState<FocusTask>({ taskId: '', nonce: 0 })
  /** 页头图标与项目记忆的「打开运行参数」（后者先切到计划页），并让 RunParamsSettings 打开编辑弹窗。 */
  const [runParamsOpen, setRunParamsOpen] = useState(0)
  const [focusInbox, setFocusInbox] = useState<FocusInbox | null>(null)
  const focusInboxItem = (itemId: string): void => {
    setActive('topics')
    setFocusInbox((previous) => ({ itemId, nonce: nextFocusNonce(previous) + 1 }))
  }
  const focusPlanTask = (taskId: string): void => {
    setActive('plan')
    setFocusTask((previous) => ({ taskId, nonce: previous.nonce + 1 }))
  }
  const request = useSyncExternalStore(coworkPanelNavigation.subscribe, coworkPanelNavigation.getSnapshot)
  useEffect(() => applyPanelNavigation(request, setActive, setFocusTask, focusInboxItem), [request])
  const tab = PANEL_TABS.find((entry) => entry.id === active) ?? PANEL_TABS[0]
  return {
    active,
    setActive,
    tab,
    focusTask,
    runParamsOpen,
    setRunParamsOpen,
    focusInbox,
    focusInboxItem,
    focusPlanTask,
  }
}

interface PanelLive {
  readonly liveState: ReturnType<typeof useLivePanel>
  readonly livePlan: ReturnType<typeof pickPlan>
  readonly livePlanView: ReturnType<typeof planViewData>
  readonly panelDefaults: ReturnType<typeof projectRunParamsDefaults>
  readonly panelMaxActive: number
  readonly runInFlight: number
  readonly runState: string
}

function usePanelLive(stream: SimulatedEventStream, live: LiveCore | null): PanelLive {
  const liveState = useLivePanel(stream, live)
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
  const panelDefaults = projectRunParamsDefaults(liveState.projection.projectRunParams)
  const panelMaxActive = livePlan === null
    ? DEFAULT_RUN_PARAMS.maxActiveTopics
    : effectiveRunParams(panelDefaults, livePlan).params.maxActiveTopics
  const runInFlight = liveState.runtime?.health.normal ?? 0
  const runState = livePlan?.status === 'paused' ? '已暂停' : '运行中'
  return { liveState, livePlan, livePlanView, panelDefaults, panelMaxActive, runInFlight, runState }
}

/** live 的计划页、主题页、项目记忆、工作项、活动流有真实投影时不再显示通用空状态；演示数据保持现行基线。 */
function isPanelEmptyHidden(
  tab: (typeof PANEL_TABS)[number],
  demo: PanelDemo | null,
  live: LiveCore | null,
  livePlan: ReturnType<typeof pickPlan>,
): boolean {
  if (tab.id === 'plan' && live !== null) return true
  if (tab.id === 'work-items' && live !== null) return true
  if (tab.id === 'activity' && live !== null) return true
  if (tab.id === 'topics' && (demo !== null || (live !== null && livePlan !== null))) return true
  if (tab.id === 'memory' && live !== null) return true
  return false
}

function shouldShowStatus(
  tab: (typeof PANEL_TABS)[number],
  live: LiveCore | null,
  liveState: ReturnType<typeof useLivePanel>,
  livePlan: ReturnType<typeof pickPlan>,
): boolean {
  return tab.id === 'plan' && live !== null && liveState.loaded && livePlan !== null
}

function PanelStatus({
  context,
  nav,
  liveModel,
}: {
  readonly context: HostContext
  readonly nav: PanelNavigation
  readonly liveModel: PanelLive
}): ReactElement {
  return (
    <div className="cwl-panel-status" data-testid="panel-status">
      <h2 className="cwl-panel-heading">Cowork</h2>
      <span className="cwl-panel-project">{context.projectName}</span>
      <span className="cwl-panel-run" data-testid="panel-run-state">
        <span className="cwl-panel-run-dot" aria-hidden="true" />
        {liveModel.runState} · {liveModel.runInFlight}/{liveModel.panelMaxActive} 并发
      </span>
      <button
        type="button"
        className="cwl-panel-icon"
        data-testid="panel-run-params"
        aria-label="运行参数"
        title="运行参数"
        onClick={() => nav.setRunParamsOpen((value) => value + 1)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="17" r="2" />
        </svg>
      </button>
    </div>
  )
}

function PanelTabs({
  active,
  onSelect,
}: {
  readonly active: PanelTabId
  readonly onSelect: (id: PanelTabId) => void
}): ReactElement {
  return (
    <div className="cwl-panel-tabs" role="tablist" aria-label="Cowork 视图">
      {PANEL_TABS.map((tab) => (
        <Button
          key={tab.id}
          role="tab"
          className="cwl-panel-tab"
          variant="ghost"
          testId={`panel-tab-${tab.id}`}
          ariaSelected={tab.id === active}
          ariaControls={`cwl-panel-${tab.id}`}
          onClick={() => onSelect(tab.id)}
        >
          {tab.label}
        </Button>
      ))}
    </div>
  )
}

function LivePlanPanel({
  live,
  liveModel,
  nav,
}: {
  readonly live: LiveCore
  readonly liveModel: PanelLive
  readonly nav: PanelNavigation
}): ReactElement | null {
  const { liveState, livePlan, livePlanView } = liveModel
  if (livePlan === null) return null
  const pendingInboxCount = [...liveState.projection.inbox.values()].filter((item) => item.resolvedAt === null).length
  const defaults = projectRunParamsDefaults(liveState.projection.projectRunParams)
  return (
    <div className="cwl-plan-layout" data-testid="plan-layout">
      <div className="cwl-plan-layout-main">
        {livePlanView === null ? null : (
          <>
            <PlanViews
              data={livePlanView}
              focusTaskId={nav.focusTask.nonce > 0 ? nav.focusTask.taskId : null}
              focusNonce={nav.focusTask.nonce}
              onFocusInbox={nav.focusInboxItem}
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
        <RunParamsSettings
          plan={livePlan}
          defaults={defaults}
          openRequest={nav.runParamsOpen}
          onOpenRequestHandled={() => nav.setRunParamsOpen(0)}
          onSave={(patch) => live.setRunParams(livePlan.planId, patch)}
          onSaveDefaults={(patch) => live.setProjectRunParams(patch)}
        />
      </div>
    </div>
  )
}

function PlanTab({
  live,
  liveModel,
  nav,
  demo,
}: {
  readonly live: LiveCore | null
  readonly liveModel: PanelLive
  readonly nav: PanelNavigation
  readonly demo: PanelDemo | null
}): ReactElement | null {
  const livePanel = live === null || liveModel.livePlan === null
    ? null
    : <LivePlanPanel live={live} liveModel={liveModel} nav={nav} />
  const demoPanel = demo === null ? null : <Inbox items={demo.inbox} />
  if (livePanel === null && demoPanel === null) return null
  return <>{livePanel}{demoPanel}</>
}

function MemoryTab({
  live,
  liveModel,
  nav,
}: {
  readonly live: LiveCore | null
  readonly liveModel: PanelLive
  readonly nav: PanelNavigation
}): ReactElement | null {
  if (live === null || !liveModel.liveState.loaded) return null
  const utcOffsetMinutes = liveModel.livePlan === null
    ? DEFAULT_RUN_PARAMS.utcOffsetMinutes
    : effectiveRunParams(
      projectRunParamsDefaults(liveModel.liveState.projection.projectRunParams),
      liveModel.livePlan,
    ).params.utcOffsetMinutes
  return (
    <LiveProjectMemory
      live={live}
      projection={liveModel.liveState.projection}
      emptyText={nav.tab.empty}
      utcOffsetMinutes={utcOffsetMinutes}
      onOpenRunParams={() => {
        nav.setActive('plan')
        nav.setRunParamsOpen((value) => value + 1)
      }}
      onOpenMasterSession={() => mainAreaNavigation.open('chat')}
    />
  )
}

function WorkItemsTab({
  live,
  liveModel,
  nav,
}: {
  readonly live: LiveCore | null
  readonly liveModel: PanelLive
  readonly nav: PanelNavigation
}): ReactElement | null {
  if (live === null) return null
  return (
    <WorkItemList live={live} projection={liveModel.liveState.projection} emptyText={nav.tab.empty} />
  )
}

function ActivityTab({
  live,
  liveModel,
  nav,
}: {
  readonly live: LiveCore | null
  readonly liveModel: PanelLive
  readonly nav: PanelNavigation
}): ReactElement | null {
  if (live === null) return null
  return (
    <ActivityStream live={live} seq={liveModel.liveState.projection.seq} emptyText={nav.tab.empty} />
  )
}

function TopicsTab({
  live,
  liveModel,
  nav,
  demo,
}: {
  readonly live: LiveCore | null
  readonly liveModel: PanelLive
  readonly nav: PanelNavigation
  readonly demo: PanelDemo | null
}): ReactElement | null {
  const livePanel = live === null || liveModel.livePlan === null
    ? null
    : (
      <LiveTopicList
        projection={liveModel.liveState.projection}
        runtime={liveModel.liveState.runtime}
        planId={liveModel.livePlan.planId}
        now={live.now()}
        live={live}
        emptyText={nav.tab.empty}
        onSelectTask={nav.focusPlanTask}
        onOpenSession={(sessionId, title) => mainAreaNavigation.open('chat', { sessionId, title })}
        focusInbox={nav.focusInbox}
      />
    )
  const demoPanel = demo === null ? null : <TopicList items={demo.topics} />
  if (livePanel === null && demoPanel === null) return null
  return <>{livePanel}{demoPanel}</>
}

function PanelBody({
  live,
  liveModel,
  nav,
  demo,
  emptyHidden,
}: {
  readonly live: LiveCore | null
  readonly liveModel: PanelLive
  readonly nav: PanelNavigation
  readonly demo: PanelDemo | null
  readonly emptyHidden: boolean
}): ReactElement {
  const { tab } = nav
  return (
    <div className="cwl-panel-body" id={`cwl-panel-${tab.id}`} role="tabpanel" data-testid={`panel-body-${tab.id}`}>
      {tab.id === 'plan' ? <PlanTab live={live} liveModel={liveModel} nav={nav} demo={demo} /> : null}
      {tab.id === 'memory' ? <MemoryTab live={live} liveModel={liveModel} nav={nav} /> : null}
      {tab.id === 'work-items' ? <WorkItemsTab live={live} liveModel={liveModel} nav={nav} /> : null}
      {tab.id === 'activity' ? <ActivityTab live={live} liveModel={liveModel} nav={nav} /> : null}
      {tab.id === 'topics' ? <TopicsTab live={live} liveModel={liveModel} nav={nav} demo={demo} /> : null}
      {/* 主题页有演示数据时列表替换空状态；计划页 live 有投影时不再显示空状态。 */}
      {emptyHidden ? null : (
        <EmptyState className="cwl-empty" role="status" testId="panel-empty">
          {tab.empty}
        </EmptyState>
      )}
    </div>
  )
}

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
  const nav = usePanelNavigation()
  const liveModel = usePanelLive(stream, live)
  const emptyHidden = isPanelEmptyHidden(nav.tab, demo, live, liveModel.livePlan)
  const showStatus = shouldShowStatus(nav.tab, live, liveModel.liveState, liveModel.livePlan)
  return (
    <section
      className="cwk-root cwl-panel"
      data-testid="cowork-panel"
      data-projection-seq={liveModel.liveState.loaded ? liveModel.liveState.projection.seq : undefined}
      data-now={live !== null && liveModel.liveState.loaded ? live.now() : undefined}
      aria-label="Cowork"
    >
      {showStatus ? <PanelStatus context={context} nav={nav} liveModel={liveModel} /> : null}
      <PanelTabs active={nav.active} onSelect={nav.setActive} />
      <PanelBody live={live} liveModel={liveModel} nav={nav} demo={demo} emptyHidden={emptyHidden} />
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
