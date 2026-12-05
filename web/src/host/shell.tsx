/**
 * 宿主壳：模拟 DSH 窗口的布局——左侧主区（主会话 / Artifact 工作室占位）、右侧栏标签。
 * 原型专用，可以丢弃；迁回时 Cowork 面板直接挂到宿主插槽。
 *
 * 标签状态住在 host-sim（useSyncExternalStore）：Cowork 固定在最前，工作项实例标签
 * 可多开、切换、关闭；关掉当前标签后回到相邻标签。
 */
import { useSyncExternalStore, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { sidebarRightTabs, type HostContext } from './host-sim.ts'

export function HostShell({ context }: { readonly context: HostContext }): ReactElement {
  const state = useSyncExternalStore(sidebarRightTabs.subscribe, sidebarRightTabs.getSnapshot)
  const current = state.tabs.find((tab) => tab.id === state.activeId)
  return (
    <div className="cwk-root cwl-host" data-testid="host-shell" data-theme={context.theme}>
      <header className="cwl-host-bar">
        <span className="cwl-host-title">dsh-cowork-lab</span>
        <span className="cwl-host-meta" data-testid="host-session">
          sessionId {context.sessionId}
        </span>
      </header>
      <main className="cwl-host-main" data-testid="host-main">
        <div className="cwl-host-placeholder">主会话（宿主模拟）</div>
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
                {tab.title}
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
