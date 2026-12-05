/**
 * Cowork 面板路由（P0：空壳）。标签顺序按界面决定：计划（默认）、主题、工作项、项目记忆、活动。
 * 只拼共享控件（web/src/shared/ui），颜色只用 --cwk-*，字重 ≤ 500，圆角只用 4/8/12/16/20/28。
 */
import { useEffect, useState, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { PanelStreamEvent } from '../../../src/protocol/index.ts'
import type { HostContext, SimulatedEventStream } from '../host/host-sim.ts'
import type { PanelDemo } from './demo.ts'
import { Inbox } from './inbox.tsx'
import { TopicList } from './topic-list.tsx'

export const PANEL_TABS = [
  { id: 'plan', label: '计划', empty: '还没有计划。在主会话里描述目标，或导入一份外部计划。' },
  { id: 'topics', label: '主题', empty: '还没有主题。' },
  { id: 'work-items', label: '工作项', empty: '还没有工作项。' },
  { id: 'memory', label: '项目记忆', empty: '项目记忆为空。' },
  { id: 'activity', label: '活动', empty: '还没有活动。' },
] as const
export type PanelTabId = (typeof PANEL_TABS)[number]['id']

interface StreamState {
  readonly connected: boolean
  readonly protocolVersion: string | null
  readonly heartbeats: number
}

function useStream(stream: SimulatedEventStream): StreamState {
  const [state, setState] = useState<StreamState>({ connected: false, protocolVersion: null, heartbeats: 0 })
  useEffect(
    () =>
      stream.subscribe((event: PanelStreamEvent) => {
        if (event.type === 'hello') setState((s) => ({ ...s, connected: true, protocolVersion: event.protocolVersion }))
        else if (event.type === 'heartbeat') setState((s) => ({ ...s, heartbeats: s.heartbeats + 1 }))
      }),
    [stream],
  )
  return state
}

export function CoworkPanel({
  context,
  stream,
  demo = null,
}: {
  readonly context: HostContext
  readonly stream: SimulatedEventStream
  /** 演示数据（?demo=p1）；没有时面板是空壳。 */
  readonly demo?: PanelDemo | null
}): ReactElement {
  const [active, setActive] = useState<PanelTabId>('plan')
  const state = useStream(stream)
  const tab = PANEL_TABS.find((t) => t.id === active) ?? PANEL_TABS[0]
  return (
    <section className="cwk-root cwl-panel" data-testid="cowork-panel" aria-label="Cowork">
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
        {tab.id === 'plan' && demo !== null ? <Inbox items={demo.inbox} /> : null}
        {tab.id === 'topics' && demo !== null ? <TopicList items={demo.topics} /> : null}
        {/* 主题页有演示数据时列表替换空状态；计划页保持 Claude 现行基线里的呈现。 */}
        {tab.id === 'topics' && demo !== null ? null : (
          <EmptyState className="cwl-empty" role="status" testId="panel-empty">
            {tab.empty}
          </EmptyState>
        )}
      </div>
      <footer className="cwl-panel-status" data-testid="stream-status">
        <span data-testid="stream-connected">{state.connected ? '已连接' : '连接中'}</span>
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
