/**
 * 工作项标签（T-0030 起，P4 Claude 接批注层与建议模式）：宿主右侧栏标签里的标题行 + 正文。
 *
 * - markdown「阅读」：宿主 MarkdownText 渲染 + 批注层（AnnotatedDocument）。
 * - markdown「修订」：建议模式，待处理建议叠在源码上，接受 / 拒绝（SuggestionView）。
 * - markdown「编辑」：块内就地编辑（EditableDocument + T-0031 的 BlockEditor），保存版本 + 1。
 * - diagram（P6，T-0039）：交给 DiagramView 的预览 / 分栏 / 源码 / 修订。
 * 正文容器带 `data-testid="work-item-body"`。
 */
import { useState, type ReactElement } from 'react'
import type { WorkItemView } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { AnnotatedDocument } from './annotation-layer.tsx'
import { CanvasView } from './canvas-view.tsx'
import { DiagramView } from './diagram-view.tsx'
import { EditableDocument } from './editable-document.tsx'
import { SuggestionView } from './suggestion-view.tsx'
import type { WorkItemActions } from './work-item-actions.ts'

export const WORK_ITEM_MODES = [
  { id: 'read', label: '阅读' },
  { id: 'review', label: '修订' },
  { id: 'edit', label: '编辑' },
] as const
export type WorkItemMode = (typeof WORK_ITEM_MODES)[number]['id']

export interface WorkItemTabProps {
  readonly view: WorkItemView
  /** null：只读（没有接上命令）。 */
  readonly actions?: WorkItemActions | null
  readonly utcOffsetMinutes?: number
  readonly initialMode?: WorkItemMode
}

export function WorkItemTab({ view, actions = null, utcOffsetMinutes = 0, initialMode = 'read' }: WorkItemTabProps): ReactElement {
  const [mode, setMode] = useState<WorkItemMode>(initialMode)
  const pendingSuggestions = view.suggestions.filter((suggestion) => suggestion.status === 'open').length
    + view.elementSuggestions.filter((suggestion) => suggestion.status === 'open').length
  const openThreads = view.threads.filter((thread) => !thread.resolved).length
  const diagram = view.item.kind === 'diagram'
  const canvas = view.item.kind === 'canvas'
  return (
    <section
      className="cwl-work-item"
      data-testid="work-item-tab"
      data-mode={diagram ? 'diagram' : canvas ? 'canvas' : mode}
    >
      <WorkItemHead view={view} openThreads={openThreads} pendingSuggestions={pendingSuggestions} />
      {diagram ? (
        <div className="cwl-work-item-body cwl-work-item-body-diagram" data-testid="work-item-body">
          <DiagramView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
        </div>
      ) : canvas ? (
        <div className="cwl-work-item-body cwl-work-item-body-canvas" data-testid="work-item-body">
          <CanvasView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
        </div>
      ) : (
        <>
          <div className="cwl-panel-tabs cwl-work-item-modes" role="tablist" aria-label="文档视图">
            {WORK_ITEM_MODES.map((entry) => (
              <Button
                key={entry.id}
                role="tab"
                variant="ghost"
                className="cwl-panel-tab"
                testId={`work-item-mode-${entry.id}`}
                ariaSelected={mode === entry.id}
                onClick={() => setMode(entry.id)}
              >
                {entry.id === 'review' && pendingSuggestions > 0 ? `${entry.label} ${pendingSuggestions}` : entry.label}
              </Button>
            ))}
          </div>
          <div className="cwl-work-item-body" data-testid="work-item-body">
            {mode === 'read' ? (
              <AnnotatedDocument view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
            ) : mode === 'review' ? (
              <SuggestionView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
            ) : (
              <EditableDocument view={view} actions={actions} />
            )}
          </div>
        </>
      )}
    </section>
  )
}

function WorkItemHead({
  view,
  openThreads,
  pendingSuggestions,
}: {
  readonly view: WorkItemView
  readonly openThreads: number
  readonly pendingSuggestions: number
}): ReactElement {
  return (
    <header className="cwl-work-item-head">
      <h2 className="cwl-work-item-title" title={view.item.title} data-testid="work-item-title">
        {view.item.title}
      </h2>
      <div className="cwl-work-item-meta">
        <span className="cwl-work-item-path" data-testid="work-item-path">{view.item.path}</span>
        <Chip className="cwl-chip" tone="neutral" testId="work-item-revision">r{view.item.revision}</Chip>
        <span className="cwl-work-item-stat" data-testid="work-item-thread-count">
          {openThreads} 条批注
        </span>
        <span className="cwl-work-item-stat" data-testid="work-item-suggestion-count">
          {pendingSuggestions} 条待处理建议
        </span>
      </div>
    </header>
  )
}
