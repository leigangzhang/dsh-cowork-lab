/**
 * 宿主壳：模拟 DSH 窗口的布局——左侧主区（主会话 / Artifact 工作室占位）、右侧栏标签。
 * 原型专用，可以丢弃；迁回时 Cowork 面板直接挂到宿主插槽。
 */
import { useState, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { sidebarRightTabs, type HostContext } from './host-sim.ts'

export function HostShell({ context }: { readonly context: HostContext }): ReactElement {
  const tabs = sidebarRightTabs.list()
  const [active, setActive] = useState(tabs[0]?.id ?? '')
  const current = tabs.find((tab) => tab.id === active)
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
          {tabs.map((tab) => (
            <Button
              key={tab.id}
              role="tab"
              variant="ghost"
              className="cwl-host-tab"
              testId={`sidebar-tab-${tab.id}`}
              ariaSelected={tab.id === active}
              onClick={() => setActive(tab.id)}
            >
              {tab.title}
            </Button>
          ))}
        </div>
        <div className="cwl-host-tab-body">{current?.render(context) ?? null}</div>
      </aside>
    </div>
  )
}
