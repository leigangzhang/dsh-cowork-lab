/**
 * Cowork 面板路由（P0：空壳；P2：live 计划的收件箱来自浏览器内投影）。
 * 标签顺序按界面决定：计划（默认）、主题、工作项、项目记忆、活动。
 * 只拼共享控件（web/src/shared/ui），颜色只用 --cwk-*，字重 ≤ 500，圆角只用 4/8/12/16/20/28。
 */
import { useEffect, useState, useSyncExternalStore, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { DecisionRecord, PanelStreamEvent } from '../../../src/protocol/index.ts'
import { projectRunParamsDefaults, type Projection, type RunParamChange } from '../../../src/core/index.ts'
import { coworkPanelNavigation, openWorkItem, type HostContext, type SimulatedEventStream } from '../host/host-sim.ts'
import type { PanelDemo } from './demo.ts'
import { Inbox } from './inbox.tsx'
import { pickPlan, useLivePanel, type LiveCore } from './live.ts'
import { planViewData } from './plan-view-data.ts'
import { PlanViews } from './plan-views.tsx'
import { ProjectMemory } from './project-memory.tsx'
import { RunParamsCard } from './run-params.tsx'
import { TopicList } from './topic-list.tsx'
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

interface StreamState {
  readonly connected: boolean
  readonly protocolVersion: string | null
  /** hello 带的快照 seq：面板据此判断要不要重拉快照。 */
  readonly seq: number | null
  readonly heartbeats: number
}

function useStream(stream: SimulatedEventStream): StreamState {
  const [state, setState] = useState<StreamState>({ connected: false, protocolVersion: null, seq: null, heartbeats: 0 })
  useEffect(
    () =>
      stream.subscribe((event: PanelStreamEvent) => {
        if (event.type === 'hello') {
          setState((s) => ({ ...s, connected: true, protocolVersion: event.protocolVersion, seq: event.seq }))
        } else if (event.type === 'heartbeat') setState((s) => ({ ...s, heartbeats: s.heartbeats + 1 }))
      }),
    [stream],
  )
  return state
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
  const [active, setActiveState] = useState<PanelTabId>(rememberedTab)
  const setActive = (id: PanelTabId): void => {
    rememberedTab = id
    setActiveState(id)
  }
  const state = useStream(stream)
  const liveState = useLivePanel(stream, live)
  const livePlan = liveState.loaded ? pickPlan(liveState.projection) : null
  const livePlanView = live !== null && livePlan !== null
    ? planViewData(liveState.projection, livePlan.planId, live.now())
    : null
  const tab = PANEL_TABS.find((t) => t.id === active) ?? PANEL_TABS[0]
  const request = useSyncExternalStore(coworkPanelNavigation.subscribe, coworkPanelNavigation.getSnapshot)
  useEffect(() => {
    if (request.nonce === 0) return undefined
    const target = PANEL_TABS.find((entry) => entry.id === request.tab)
    if (target !== undefined) setActive(target.id)
    if (request.focusInboxItemId === null) return undefined
    const itemId = request.focusInboxItemId
    const timer = window.setTimeout(() => {
      const row = document.querySelector(`[data-testid="inbox-row-${CSS.escape(itemId)}"]`)
      if (!(row instanceof HTMLElement)) return
      row.scrollIntoView({ block: 'center' })
      row.click()
    }, 50)
    return () => window.clearTimeout(timer)
  }, [request])
  // live 的计划页与项目记忆有真实投影时不再显示通用空状态；演示数据保持现行基线。
  // 工作项标签（T-0045）：live 时由列表接管（列表自己显示空状态）。
  const emptyHidden = (tab.id === 'plan' && live !== null)
    || (tab.id === 'work-items' && live !== null)
    || (tab.id === 'activity' && live !== null)
    || (tab.id === 'topics' && demo !== null)
    || (tab.id === 'memory' && live !== null)
  return (
    <section
      className="cwk-root cwl-panel"
      data-testid="cowork-panel"
      data-projection-seq={liveState.loaded ? liveState.projection.seq : undefined}
      data-now={live !== null && liveState.loaded ? live.now() : undefined}
      aria-label="Cowork"
    >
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
        {tab.id === 'plan' && live !== null && livePlan !== null ? (
          <>
            <Inbox
              items={[...liveState.projection.inbox.values()]}
              onResolve={(itemId, actionId, note) => {
                void live.resolveInbox(itemId, actionId, note).catch((error: unknown) => {
                  console.error('收件箱操作失败', error)
                })
              }}
            />
            {livePlanView === null ? null : (
              <PlanViews
                data={livePlanView}
                onResolveInbox={(itemId, actionId) => {
                  void live.resolveInbox(itemId, actionId, '').catch((error: unknown) => {
                    console.error('补丁操作失败', error)
                  })
                }}
              />
            )}
            <RunParamsCard
              plan={livePlan}
              defaults={projectRunParamsDefaults(liveState.projection.projectRunParams)}
              onSave={(patch) => live.setRunParams(livePlan.planId, patch)}
              onSaveDefaults={(patch) => live.setProjectRunParams(patch)}
            />
          </>
        ) : null}
        {tab.id === 'plan' && demo !== null ? <Inbox items={demo.inbox} /> : null}
        {tab.id === 'memory' && live !== null && liveState.loaded ? (
          <LiveProjectMemory live={live} projection={liveState.projection} emptyText={tab.empty} />
        ) : null}
        {tab.id === 'work-items' && live !== null ? (
          <WorkItemList live={live} projection={liveState.projection} emptyText={tab.empty} />
        ) : null}
        {tab.id === 'activity' && live !== null ? (
          <ActivityStream live={live} seq={liveState.projection.seq} emptyText={tab.empty} />
        ) : null}
        {tab.id === 'topics' && demo !== null ? <TopicList items={demo.topics} /> : null}
        {/* 主题页有演示数据时列表替换空状态；计划页 live 有投影时不再显示空状态。 */}
        {emptyHidden ? null : (
          <EmptyState className="cwl-empty" role="status" testId="panel-empty">
            {tab.empty}
          </EmptyState>
        )}
      </div>
      <footer className="cwl-panel-status" data-testid="stream-status">
        <span data-testid="stream-connected" data-seq={state.seq ?? undefined}>
          {state.connected ? '已连接' : '连接中'}
        </span>
        <span className="cwl-dot" aria-hidden="true">·</span>
        <span>协议 {state.protocolVersion ?? '—'}</span>
        <span className="cwl-dot" aria-hidden="true">·</span>
        <span>会话 {context.sessionId}</span>
        <span className="cwl-dot" aria-hidden="true">·</span>
        <span data-testid="stream-heartbeats" data-count={state.heartbeats}>心跳 {state.heartbeats}</span>
      </footer>
    </section>
  )
}

/** 项目记忆（live）：规则来自本地投影；决策记录（P7）按 seq 重读 live.decisions()。 */
function LiveProjectMemory({
  live,
  projection,
  emptyText,
}: {
  readonly live: LiveCore
  readonly projection: Projection
  readonly emptyText: string
}): ReactElement {
  const [decisions, setDecisions] = useState<readonly DecisionRecord[]>([])
  const [changes, setChanges] = useState<readonly RunParamChange[]>([])
  useEffect(() => {
    let alive = true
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
  return (
    <ProjectMemory
      plans={[...projection.plans.values()]}
      emptyText={emptyText}
      decisions={decisions}
      runParamChanges={changes}
      onOpenDecision={(record) => {
        void live.workItem(record.workItemId).then((view) => {
          openWorkItem(record.workItemId, view?.item.title ?? record.title)
        })
      }}
    />
  )
}
