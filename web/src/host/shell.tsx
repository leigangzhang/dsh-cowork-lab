/**
 * 宿主壳：模拟 DSH 窗口的布局——左侧主区（Chat / Cowork）+ 右侧栏标签。
 * 原型专用，可以丢弃；迁回时 Cowork 面板直接挂到宿主插槽。
 *
 * 左侧主区（T-0044）：标题行「主会话 <项目名>」+ 下划线标签 Chat / Cowork；Cowork 是 Artifact 工作室。
 * `?main=cowork` 直接开 Cowork（截图用）。
 * 右侧栏宽度（模拟宿主把侧栏放宽）：`?sidebar=wide`（窗口 70%）、`?sidebar=1200`（像素）、`?sidebar=60%`；
 * 也可以拖右侧栏左边缘调宽，双击边缘回到默认（窗口 34%，最少 360px）。P7 起所有演示都用这个主区（旧的主会话占位已去掉）。
 *
 * 标签状态住在 host-sim（useSyncExternalStore）：Cowork 固定在最前，工作项实例标签
 * 可多开、切换、关闭；关掉当前标签后回到相邻标签。
 */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactElement } from 'react'
import type { PanelStreamEvent } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { ArtifactStudio } from '../panel/artifact-studio.tsx'
import { useLivePanel, type LiveCore, type LiveProjectionState } from '../panel/live.ts'
import { attentionCount, KindBadge, useWorkItemSummaries } from '../panel/work-item-list.tsx'
import {
  mainAreaNavigation,
  sidebarRightTabs,
  type HostContext,
  type MainAreaRequest,
  type SidebarTabEntry,
  type SidebarTabSpec,
  type SimulatedEventStream,
} from './host-sim.ts'

const MAIN_TABS = [
  { id: 'chat', label: 'Chat' },
  { id: 'cowork', label: 'Cowork' },
] as const
type MainTab = (typeof MAIN_TABS)[number]['id']

const SIDEBAR_MIN_PX = 360
const MAIN_MIN_PX = 240

interface StreamState {
  readonly connected: boolean
  readonly protocolVersion: string | null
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

/** `?sidebar=`：wide → 70%；纯数字 → 像素；带 % → 窗口百分比。其它值或缺省 → null（默认宽度）。 */
export function readSidebarWidth(search: string): string | null {
  const raw = new URLSearchParams(search).get('sidebar')
  if (raw === null) return null
  if (raw === 'wide') return '70%'
  const px = /^(\d{3,4})(px)?$/.exec(raw)
  if (px !== null) return `${Math.max(SIDEBAR_MIN_PX, Number(px[1]))}px`
  const pct = /^(\d{2})%$/.exec(raw)
  if (pct !== null) return `${Math.min(90, Math.max(20, Number(pct[1])))}%`
  return null
}

function useSidebarWidth(): {
  readonly width: string | null
  readonly dragging: boolean
  readonly onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  readonly reset: () => void
} {
  const initial = useRef(typeof window === 'undefined' ? null : readSidebarWidth(window.location.search))
  const [width, setWidth] = useState<string | null>(initial.current)
  const [dragging, setDragging] = useState(false)
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    setDragging(true)
    const move = (e: PointerEvent): void => {
      // 壳左右各有 8px 内边距；右侧栏右缘 = 窗口宽 - 8。
      const max = window.innerWidth - 16 - 8 - MAIN_MIN_PX
      const next = Math.round(Math.min(max, Math.max(SIDEBAR_MIN_PX, window.innerWidth - 8 - e.clientX)))
      setWidth(`${next}px`)
    }
    const up = (): void => {
      setDragging(false)
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
      handle.removeEventListener('pointercancel', up)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
    handle.addEventListener('pointercancel', up)
  }
  return { width, dragging, onPointerDown, reset: () => setWidth(null) }
}

export function HostShell({
  context,
  live,
  stream,
}: {
  readonly context: HostContext
  readonly live: LiveCore | null
  readonly stream: SimulatedEventStream
}): ReactElement {
  const state = useSyncExternalStore(sidebarRightTabs.subscribe, sidebarRightTabs.getSnapshot)
  const streamState = useStream(stream)
  const liveState = useLivePanel(stream, live)
  const [mainTab, setMainTab] = useState<MainTab>(context.mainTab ?? 'chat')
  const mainRequest = useSyncExternalStore(mainAreaNavigation.subscribe, mainAreaNavigation.getSnapshot)
  useEffect(() => {
    if (mainRequest.nonce > 0) setMainTab(mainRequest.tab)
  }, [mainRequest])
  const current = state.tabs.find((tab) => tab.id === state.activeId)
  // T-0045：工作项标签的种类图标与 Cowork 标签的计数（待确认 + 需反馈）。
  const summaries = useWorkItemSummaries(live, liveState.projection) ?? []
  const kindByTab = new Map(summaries.map((entry) => [`work-item:${entry.view.item.workItemId}`, entry.view.item.kind]))
  const coworkBadge = attentionCount(summaries)
  const sidebar = useSidebarWidth()
  const shellStyle = sidebar.width === null ? undefined : ({ '--cwl-sidebar-width': sidebar.width } as CSSProperties)
  const studioEmpty = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('studio') === 'empty'

  return (
    <div
      className="cwk-root cwl-host"
      data-testid="host-shell"
      data-theme={context.theme}
      data-resizing={sidebar.dragging ? 'true' : undefined}
      style={shellStyle}
    >
      <HostHeader context={context} streamState={streamState} />
      <MainArea
        context={context}
        mainTab={mainTab}
        mainRequest={mainRequest}
        live={live}
        liveState={liveState}
        studioEmpty={studioEmpty}
        onSelectTab={setMainTab}
      />
      <aside className="cwl-host-sidebar" data-testid="host-sidebar" aria-label="右侧栏">
        <div
          className="cwl-host-resizer"
          data-testid="host-sidebar-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="拖动调整右侧栏宽度，双击复原"
          data-dragging={sidebar.dragging ? 'true' : undefined}
          onPointerDown={sidebar.onPointerDown}
          onDoubleClick={sidebar.reset}
        />
        <SidebarTabs
          tabs={state.tabs}
          activeId={state.activeId}
          kindByTab={kindByTab}
          coworkBadge={coworkBadge}
        />
        <div className="cwl-host-tab-body">{current?.render(context) ?? null}</div>
      </aside>
    </div>
  )
}

/** 顶部标题行：宿主标题、会话 id 与流状态。 */
function HostHeader({
  context,
  streamState,
}: {
  readonly context: HostContext
  readonly streamState: StreamState
}): ReactElement {
  return (
    <header className="cwl-host-bar">
      <span className="cwl-host-title">dsh-cowork-lab</span>
      <span className="cwl-host-meta" data-testid="host-session">
        sessionId {context.sessionId}
      </span>
      <StreamStatus context={context} streamState={streamState} />
    </header>
  )
}

function StreamStatus({
  context,
  streamState,
}: {
  readonly context: HostContext
  readonly streamState: StreamState
}): ReactElement {
  return (
    <span className="cwl-host-stream" data-testid="stream-status">
      <span data-testid="stream-connected" data-seq={streamState.seq ?? undefined}>
        {streamState.connected ? '已连接' : '连接中'}
      </span>
      <span className="cwl-dot" aria-hidden="true">·</span>
      <span>协议 {streamState.protocolVersion ?? '—'}</span>
      <span className="cwl-dot" aria-hidden="true">·</span>
      <span>会话 {context.sessionId}</span>
      <span className="cwl-dot" aria-hidden="true">·</span>
      <span data-testid="stream-heartbeats" data-count={streamState.heartbeats}>心跳 {streamState.heartbeats}</span>
    </span>
  )
}

/** 左侧主区：标题、Chat / Cowork 标签与标签体。 */
function MainArea({
  context,
  mainTab,
  mainRequest,
  live,
  liveState,
  studioEmpty,
  onSelectTab,
}: {
  readonly context: HostContext
  readonly mainTab: MainTab
  readonly mainRequest: MainAreaRequest
  readonly live: LiveCore | null
  readonly liveState: LiveProjectionState
  readonly studioEmpty: boolean
  readonly onSelectTab: (tab: MainTab) => void
}): ReactElement {
  return (
    <main className="cwl-host-main" data-testid="host-main" data-main={mainTab}>
      <div className="cwl-main">
        <header className="cwl-main-head">
          <div className="cwl-main-title-row">
            <h1 className="cwl-main-title">
              <span>主会话</span>
              <span className="cwl-main-project">{context.projectName}</span>
            </h1>
          </div>
          <MainTabs mainTab={mainTab} onSelect={onSelectTab} />
        </header>
        <div
          className="cwl-main-body"
          id={`cwl-main-${mainTab}`}
          role="tabpanel"
          data-testid="main-body"
        >
          {mainTab === 'chat' ? (
            <ChatPane session={mainRequest.session} />
          ) : (
            <ArtifactStudio
              live={live}
              seq={liveState.projection.seq}
              forceEmpty={studioEmpty}
            />
          )}
        </div>
      </div>
    </main>
  )
}

function MainTabs({
  mainTab,
  onSelect,
}: {
  readonly mainTab: MainTab
  readonly onSelect: (tab: MainTab) => void
}): ReactElement {
  return (
    <div className="cwl-main-tabs" role="tablist" aria-label="主会话视图">
      {MAIN_TABS.map((tab) => (
        <Button
          key={tab.id}
          role="tab"
          variant="ghost"
          className="cwl-main-tab"
          testId={`main-tab-${tab.id}`}
          ariaSelected={mainTab === tab.id}
          ariaControls={`cwl-main-${tab.id}`}
          onClick={() => onSelect(tab.id)}
        >
          {tab.label}
        </Button>
      ))}
    </div>
  )
}

function ChatPane({ session }: { readonly session: MainAreaRequest['session'] }): ReactElement {
  return (
    <div className="cwl-main-chat" data-testid="main-chat">
      {session === null ? (
        <>
          <p className="cwl-main-chat-title">主会话（宿主模拟）</p>
          <p className="cwl-main-chat-note">Chat 对话在真宿主里显示；这里只保留占位。</p>
        </>
      ) : (
        <>
          <p className="cwl-main-chat-title">主题会话「{session.title}」</p>
          <p className="cwl-main-chat-note">会话 {session.sessionId} 的对话在真宿主里显示；这里只保留占位。</p>
          <Button variant="ghost" className="cwl-btn" testId="main-chat-back" onClick={() => mainAreaNavigation.open('chat')}>
            回到主会话
          </Button>
        </>
      )}
    </div>
  )
}

/** 右侧栏标签条：每个标签是一个可选中的 tab，可关的标签右侧多一个关闭按钮。 */
function SidebarTabs({
  tabs,
  activeId,
  kindByTab,
  coworkBadge,
}: {
  readonly tabs: readonly SidebarTabEntry[]
  readonly activeId: string
  readonly kindByTab: ReadonlyMap<string, SidebarTabSpec['icon']>
  readonly coworkBadge: number
}): ReactElement {
  return (
    <div className="cwl-host-tabs" role="tablist">
      {tabs.map((tab) => (
        <SidebarTab
          key={tab.id}
          tab={tab}
          active={tab.id === activeId}
          icon={tab.icon ?? kindByTab.get(tab.id)}
          coworkBadge={coworkBadge}
        />
      ))}
    </div>
  )
}

function SidebarTab({
  tab,
  active,
  icon,
  coworkBadge,
}: {
  readonly tab: SidebarTabEntry
  readonly active: boolean
  readonly icon: SidebarTabSpec['icon']
  readonly coworkBadge: number
}): ReactElement {
  return (
    <div className="cwl-host-tab-item">
      <Button
        role="tab"
        variant="ghost"
        className="cwl-host-tab"
        testId={`sidebar-tab-${tab.id}`}
        ariaSelected={active}
        onClick={() => sidebarRightTabs.activate(tab.id)}
      >
        <span className="cwl-host-tab-inner">
          <TabIcon icon={icon} />
          {tab.title}
          <TabBadge tab={tab} coworkBadge={coworkBadge} />
        </span>
      </Button>
      {tab.closable ? (
        <Button
          variant="ghost"
          className="cwl-btn cwl-host-tab-close"
          testId={`sidebar-tab-close-${tab.id}`}
          ariaLabel={`关闭 ${tab.title}`}
          onClick={() => sidebarRightTabs.close(tab.id)}
        >
          ×
        </Button>
      ) : null}
    </div>
  )
}

/** 标签计数：显式 badge 优先；Cowork 标签缺省时用待确认 + 需反馈的计数。 */
function TabBadge({
  tab,
  coworkBadge,
}: {
  readonly tab: SidebarTabSpec
  readonly coworkBadge: number
}): ReactElement | null {
  const badge = tab.badge ?? (tab.id === 'cowork' ? coworkBadge : 0)
  if (badge <= 0) return null
  return (
    <span className="cwl-host-tab-badge" data-testid={`sidebar-tab-badge-${tab.id}`}>
      {tab.badge ?? coworkBadge}
    </span>
  )
}

function TabIcon({ icon }: { readonly icon: SidebarTabSpec['icon'] }): ReactElement | null {
  if (icon === undefined) return null
  if (icon === 'cowork') return <span className="cwl-host-tab-icon-cowork" aria-hidden="true" />
  return <KindBadge kind={icon} small />
}
