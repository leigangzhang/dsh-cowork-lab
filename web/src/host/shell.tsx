/**
 * 宿主壳：模拟 DSH 窗口的布局——左侧主区（Chat / Cowork）+ 右侧栏标签。
 * 原型专用，可以丢弃；迁回时 Cowork 面板直接挂到宿主插槽。
 *
 * 左侧主区（T-0044）：标题行「主会话 <项目名>」+ 下划线标签 Chat / Cowork；Cowork 是 Artifact 工作室。
 * `?main=cowork` 直接开 Cowork（截图用）。P7 起所有演示都用这个主区（旧的主会话占位已去掉）。
 *
 * 标签状态住在 host-sim（useSyncExternalStore）：Cowork 固定在最前，工作项实例标签
 * 可多开、切换、关闭；关掉当前标签后回到相邻标签。
 */
import { useEffect, useState, useSyncExternalStore, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { ArtifactStudio } from '../panel/artifact-studio.tsx'
import { useLivePanel, type LiveCore } from '../panel/live.ts'
import { attentionCount, KindBadge, useWorkItemSummaries } from '../panel/work-item-list.tsx'
import {
  mainAreaNavigation,
  sidebarRightTabs,
  type HostContext,
  type SidebarTabSpec,
  type SimulatedEventStream,
} from './host-sim.ts'

const MAIN_TABS = [
  { id: 'chat', label: 'Chat' },
  { id: 'cowork', label: 'Cowork' },
] as const
type MainTab = (typeof MAIN_TABS)[number]['id']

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
  const studioEmpty = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('studio') === 'empty'

  return (
    <div className="cwk-root cwl-host" data-testid="host-shell" data-theme={context.theme}>
      <header className="cwl-host-bar">
        <span className="cwl-host-title">dsh-cowork-lab</span>
        <span className="cwl-host-meta" data-testid="host-session">
          sessionId {context.sessionId}
        </span>
      </header>
      <main className="cwl-host-main" data-testid="host-main" data-main={mainTab}>
        <div className="cwl-main">
          <header className="cwl-main-head">
            <div className="cwl-main-title-row">
              <h1 className="cwl-main-title">
                主会话 <span className="cwl-main-project">{context.projectName}</span>
              </h1>
            </div>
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
                  onClick={() => setMainTab(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </header>
          <div
            className="cwl-main-body"
            id={`cwl-main-${mainTab}`}
            role="tabpanel"
            data-testid="main-body"
          >
            {mainTab === 'chat' ? (
              <div className="cwl-main-chat" data-testid="main-chat">
                <p className="cwl-main-chat-title">主会话（宿主模拟）</p>
                <p className="cwl-main-chat-note">Chat 对话在真宿主里显示；这里只保留占位。</p>
              </div>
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
      <aside className="cwl-host-sidebar" data-testid="host-sidebar" aria-label="右侧栏">
        <div className="cwl-host-tabs" role="tablist">
          {state.tabs.map((tab) => (
            <div className="cwl-host-tab-item" key={tab.id}>
              <Button
                role="tab"
                variant="ghost"
                className="cwl-host-tab"
                testId={`sidebar-tab-${tab.id}`}
                ariaSelected={tab.id === state.activeId}
                onClick={() => sidebarRightTabs.activate(tab.id)}
              >
                <span className="cwl-host-tab-inner">
                  <TabIcon icon={tab.icon ?? kindByTab.get(tab.id)} />
                  {tab.title}
                  {(tab.badge ?? (tab.id === 'cowork' ? coworkBadge : 0)) > 0 ? (
                    <span className="cwl-host-tab-badge" data-testid={`sidebar-tab-badge-${tab.id}`}>
                      {tab.badge ?? coworkBadge}
                    </span>
                  ) : null}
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
          ))}
        </div>
        <div className="cwl-host-tab-body">{current?.render(context) ?? null}</div>
      </aside>
    </div>
  )
}

function TabIcon({ icon }: { readonly icon: SidebarTabSpec['icon'] }): ReactElement | null {
  if (icon === undefined) return null
  if (icon === 'cowork') return <span className="cwl-host-tab-icon-cowork" aria-hidden="true" />
  return <KindBadge kind={icon} small />
}
