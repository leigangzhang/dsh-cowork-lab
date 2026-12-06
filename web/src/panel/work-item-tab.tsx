/**
 * 工作项标签（T-0030 起，P4 Claude 接批注层与建议模式；P6 补充 T-0045 改标签头）：宿主右侧栏标签里的标签头 + 正文 + 状态行。
 *
 * - 标签头：左边 `<path> · 工作项 · <任务标题> <taskId>`；右边 markdown 的模式分段（阅读 / 编辑 / 源码 / 修订），
 *   「批注 N」开关批注栏，主按钮「确认」（POST /work-items/:id/confirm），当前版本已确认时显示「已确认」并禁用。
 *   「修订」保留为第四段（有待处理建议时带数字）：把建议叠进阅读态要重写批注层的锚点布局，成本高，见 T-0045 交付说明。
 * - markdown「阅读」：宿主 MarkdownText 渲染 + 批注层（AnnotatedDocument）。
 * - markdown「编辑」：块内就地编辑（EditableDocument + T-0031 的 BlockEditor），保存版本 + 1。
 * - markdown「源码」：只读源码，带行号。
 * - markdown「修订」：建议模式，待处理建议叠在源码上，接受 / 拒绝（SuggestionView）。
 * - diagram（P6，T-0039）/ canvas（T-0040）：交给 DiagramView / CanvasView，它们有自己的视图切换。
 * - 状态行：`实时 · r<revision>`。
 * 正文容器带 `data-testid="work-item-body"`。
 */
import { useState, type ReactElement } from 'react'
import type { WorkItemView } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { AnnotatedDocument } from './annotation-layer.tsx'
import { CanvasView } from './canvas-view.tsx'
import { DiagramView } from './diagram-view.tsx'
import { EditableDocument } from './editable-document.tsx'
import { SuggestionView } from './suggestion-view.tsx'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

export const WORK_ITEM_MODES = [
  { id: 'read', label: '阅读' },
  { id: 'edit', label: '编辑' },
  { id: 'source', label: '源码' },
  { id: 'review', label: '修订' },
] as const
export type WorkItemMode = (typeof WORK_ITEM_MODES)[number]['id']

/** 标签头里的任务：没有任务（手动打开）为 null。 */
export interface WorkItemTaskRef {
  readonly taskId: string
  readonly title: string
}

export interface WorkItemTabProps {
  readonly view: WorkItemView
  /** null：只读（没有接上命令）。 */
  readonly actions?: WorkItemActions | null
  readonly task?: WorkItemTaskRef | null
  readonly utcOffsetMinutes?: number
  readonly initialMode?: WorkItemMode
}

export function WorkItemTab({
  view,
  actions = null,
  task = null,
  utcOffsetMinutes = 0,
  initialMode = 'read',
}: WorkItemTabProps): ReactElement {
  const [mode, setMode] = useState<WorkItemMode>(initialMode)
  const [showThreads, setShowThreads] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pendingSuggestions = view.suggestions.filter((suggestion) => suggestion.status === 'open').length
    + view.elementSuggestions.filter((suggestion) => suggestion.status === 'open').length
  const openThreads = view.threads.filter((thread) => !thread.resolved).length
  const diagram = view.item.kind === 'diagram'
  const canvas = view.item.kind === 'canvas'
  const confirmed = view.confirmedRevision === view.item.revision

  const confirm = (): void => {
    if (actions === null || confirmed || confirming) return
    setConfirming(true)
    setError(null)
    actions.confirm(view.item.revision).then(
      () => setConfirming(false),
      (reason: unknown) => {
        setConfirming(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  return (
    <section
      className="cwl-work-item"
      data-testid="work-item-tab"
      data-mode={diagram ? 'diagram' : canvas ? 'canvas' : mode}
      data-threads={showThreads ? 'shown' : 'hidden'}
      data-suggestions={pendingSuggestions}
    >
      <header className="cwl-work-item-head">
        <p className="cwl-work-item-crumb" data-testid="work-item-crumb">
          <span className="cwl-work-item-path" data-testid="work-item-path">{view.item.path}</span>
          <span className="cwl-work-item-crumb-rest">
            {'\u00a0· 工作项'}
            {task === null ? ' · 手动打开' : ` · ${task.title} ${task.taskId}`}
          </span>
        </p>
        <div className="cwl-work-item-tools">
          {diagram || canvas ? null : (
            <div className="cwl-work-item-modes" role="tablist" aria-label="文档视图">
              {WORK_ITEM_MODES.map((entry) => (
                  <Button
                    key={entry.id}
                    role="tab"
                    variant="ghost"
                    className="cwl-btn cwl-work-item-mode"
                    testId={`work-item-mode-${entry.id}`}
                    ariaSelected={mode === entry.id}
                    onClick={() => setMode(entry.id)}
                  >
                    {entry.id === 'review' && pendingSuggestions > 0 ? `${entry.label} ${pendingSuggestions}` : entry.label}
                  </Button>
                ))}
            </div>
          )}
          <Button
            variant="secondary"
            className="cwl-btn cwl-work-item-threads"
            testId="work-item-thread-count"
            ariaPressed={showThreads}
            onClick={() => setShowThreads((value) => !value)}
          >
            批注 {openThreads}
          </Button>
          <Button
            variant="primary"
            className="cwl-btn cwl-work-item-confirm"
            testId="work-item-confirm"
            disabled={actions === null || confirmed || confirming}
            onClick={confirm}
          >
            {confirmed ? '已确认' : '确认'}
          </Button>
        </div>
      </header>
      {error === null ? null : <p className="cwl-work-item-error" role="alert" data-testid="work-item-error">{error}</p>}
      {diagram ? (
        <div className="cwl-work-item-body cwl-work-item-body-diagram" data-testid="work-item-body">
          <DiagramView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
        </div>
      ) : canvas ? (
        <div className="cwl-work-item-body cwl-work-item-body-canvas" data-testid="work-item-body">
          <CanvasView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
        </div>
      ) : (
        <div className="cwl-work-item-body" data-testid="work-item-body">
          {mode === 'read' ? (
            <AnnotatedDocument view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
          ) : mode === 'review' ? (
            <SuggestionView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
          ) : mode === 'source' ? (
            <SourceView text={view.item.text} />
          ) : (
            <EditableDocument view={view} actions={actions} />
          )}
        </div>
      )}
      <footer className="cwl-work-item-foot">
        <span className="cwl-wil-live" aria-hidden="true" />
        <span>实时 · <span data-testid="work-item-revision">r{view.item.revision}</span></span>
      </footer>
    </section>
  )
}

function SourceView({ text }: { readonly text: string }): ReactElement {
  const lines = text.replace(/\n$/, '').split('\n')
  return (
    <ol className="cwl-work-item-source" data-testid="work-item-source">
      {lines.map((line, index) => (
        <li key={index} className="cwl-work-item-source-line">
          <span className="cwl-work-item-source-no" aria-hidden="true">{index + 1}</span>
          <code>{line === '' ? ' ' : line}</code>
        </li>
      ))}
    </ol>
  )
}
