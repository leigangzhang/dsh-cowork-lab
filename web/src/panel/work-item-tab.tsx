/**
 * 工作项标签（T-0030 起，P4 Claude 接批注层与建议模式；P6 补充 T-0045 改标签头）：宿主右侧栏标签里的标签头 + 正文 + 状态行。
 *
 * - 标签头：左边 `<path> · 工作项 · <任务标题> <taskId>`；右边 markdown 的模式分段（阅读 / 编辑 / 源码 / 修订），
 *   「批注 N」开关批注栏，主按钮「确认」（POST /work-items/:id/confirm），当前版本已确认时显示「已确认」并禁用。
 *   P7 按设计稿把「修订」并进阅读（用户 2026-12-06 定），只剩三段。
 * - markdown「阅读」：宿主 MarkdownText 渲染 + 批注层（AnnotatedDocument）；待处理建议直接画在正文上，
 *   卡片栏顶部「建议 N 处」汇总卡（逐处查看 / 全部接受）。
 * - markdown「编辑」：块内就地编辑（EditableDocument + T-0031 的 BlockEditor），保存版本 + 1。
 * - markdown「源码」：只读源码，带行号。
 * - diagram（P6，T-0039）/ canvas（T-0040）：交给 DiagramView / CanvasView，它们有自己的视图切换。
 * - 状态行：`实时 · r<revision>`。
 * 正文容器带 `data-testid="work-item-body"`。
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { WorkItemView } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { AnnotatedDocument, RAIL_BELOW } from './annotation-layer.tsx'
import { CanvasView } from './canvas-view.tsx'
import { DiagramView } from './diagram-view.tsx'
import { EditableDocument, WIDE_MIN_PX } from './editable-document.tsx'
import { ThreadDrawer } from './thread-drawer.tsx'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

export const WORK_ITEM_MODES = [
  { id: 'read', label: '阅读' },
  { id: 'edit', label: '编辑' },
  { id: 'source', label: '源码' },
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
  readonly topicName?: string | null
  readonly topicActive?: boolean
  readonly topicTitle?: string | null
  readonly onBack?: (() => void) | null
  readonly utcOffsetMinutes?: number
  readonly initialMode?: WorkItemMode
  /** 打开正文里指向的工作项文件（图表的链接卡）；没接上时链接走普通跳转。 */
  readonly onOpenPath?: (path: string) => void
}

export function WorkItemTab({
  view,
  actions = null,
  task = null,
  topicName = null,
  topicActive = false,
  topicTitle = null,
  onBack = null,
  utcOffsetMinutes = 0,
  initialMode = 'read',
  onOpenPath,
}: WorkItemTabProps): ReactElement {
  const [mode, setMode] = useState<WorkItemMode>(initialMode)
  const [showThreads, setShowThreads] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [outlineSlot, setOutlineSlot] = useState<HTMLSpanElement | null>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const element = sectionRef.current
    if (element === null) return undefined
    const measure = (): void => setWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const [error, setError] = useState<string | null>(null)
  const pendingSuggestions = view.suggestions.filter((suggestion) => suggestion.status === 'open').length
    + view.elementSuggestions.filter((suggestion) => suggestion.status === 'open').length
  const openThreads = view.threads.filter((thread) => !thread.resolved).length
  // 同一批注下有多条建议并进汇总卡时，批注按钮把它们一起计数（设计稿的「批注 3」= 1 条批注 + 2 处建议）。
  const groupedSuggestions = view.suggestions.filter((suggestion) => suggestion.threadId !== null && suggestion.status === 'open').length
  const diagram = view.item.kind === 'diagram'
  const canvas = view.item.kind === 'canvas'
  const editDoc = !diagram && !canvas && mode === 'edit'
  const confirmed = view.confirmedRevision === view.item.revision
  // 源码和窄栏编辑旁边没有批注栏：「批注」改为开关右侧的批注列。
  const drawerMode = !diagram && !canvas && (mode === 'source' || (mode === 'edit' && width > 0 && width < WIDE_MIN_PX))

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

  if (canvas) {
    return (
      <section
        className="cwl-work-item"
        data-testid="work-item-tab"
        data-mode="canvas"
        data-threads={showThreads ? 'shown' : 'hidden'}
        data-suggestions={pendingSuggestions}
      >
        <div className="cwl-work-item-body cwl-work-item-body-canvas" data-testid="work-item-body">
          <CanvasView
            view={view}
            actions={actions}
            task={task}
            utcOffsetMinutes={utcOffsetMinutes}
            openThreads={openThreads}
            confirmed={confirmed}
            confirming={confirming}
            confirmError={error}
            onConfirm={confirm}
            onBack={onBack}
          />
        </div>
      </section>
    )
  }

  return (
    <section
      ref={sectionRef}
      className="cwl-work-item"
      data-testid="work-item-tab"
      data-mode={diagram ? 'diagram' : canvas ? 'canvas' : mode}
      data-threads={showThreads ? 'shown' : 'hidden'}
      data-suggestions={pendingSuggestions}
    >
      {diagram ? null : (
        <header className={editDoc ? 'cwl-work-item-head cwl-work-item-head-edit' : 'cwl-work-item-head'}>
          {editDoc ? (
            <div className="cwl-wi-edit-head-left" data-testid="work-item-crumb">
              <button
                type="button"
                className="cwl-wi-back"
                aria-label="返回工作项列表"
                disabled={onBack === null}
                title={onBack === null ? '当前为独立视图' : '返回工作项列表'}
                onClick={onBack ?? undefined}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </button>
              <h1 className="cwl-wi-edit-title">{view.item.title}</h1>
              <span className="cwl-work-item-path" data-testid="work-item-path">{view.item.path}</span>
              {topicName !== null && topicActive ? (
                <span className="cwl-wi-edit-badge">
                  <span className="cwl-wi-edit-badge-dot" aria-hidden="true" />
                  {topicName} 正在修改
                </span>
              ) : null}
            </div>
          ) : (
            <p className="cwl-work-item-crumb" data-testid="work-item-crumb">
              <span className="cwl-work-item-path" data-testid="work-item-path">{view.item.path}</span>{' '}
              <span className="cwl-work-item-crumb-rest">
                {'· 工作项'}
                {task === null ? ' · 手动打开' : ` · ${view.item.title} ${task.taskId}`}
              </span>
            </p>
          )}
          <div className="cwl-work-item-tools">
            {mode === 'read' ? <span className="cwl-work-item-outline-slot" ref={setOutlineSlot} /> : null}
            {canvas ? null : (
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
                      {entry.label}
                    </Button>
                  ))}
              </div>
            )}
            <Button
              variant="secondary"
              className="cwl-btn cwl-work-item-threads"
              testId="work-item-thread-count"
              ariaPressed={drawerMode ? drawerOpen : showThreads}
              onClick={() => {
                if (drawerMode) setDrawerOpen((value) => !value)
                else setShowThreads((value) => !value)
              }}
            >
              批注 {openThreads + (groupedSuggestions > 1 ? groupedSuggestions : 0)}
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
      )}
      {error === null ? null : <p className="cwl-work-item-error" role="alert" data-testid="work-item-error">{error}</p>}
      {diagram ? (
        <div className="cwl-work-item-body cwl-work-item-body-diagram" data-testid="work-item-body">
          <DiagramView
            view={view}
            actions={actions}
            topicTitle={topicTitle}
            showThreads={showThreads}
            onToggleThreads={() => setShowThreads((value) => !value)}
            utcOffsetMinutes={utcOffsetMinutes}
          />
        </div>
      ) : canvas ? (
        <div className="cwl-work-item-body cwl-work-item-body-canvas" data-testid="work-item-body">
          <CanvasView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
        </div>
      ) : (
        <div className="cwl-work-item-split">
        <div className={editDoc ? 'cwl-work-item-body cwl-work-item-body-edit' : 'cwl-work-item-body'} data-testid="work-item-body">
          {mode === 'read' ? (
            <AnnotatedDocument
              view={view}
              actions={actions}
              utcOffsetMinutes={utcOffsetMinutes}
              onOpenPath={onOpenPath}
              showThreads={showThreads}
              onShowThreads={() => setShowThreads(true)}
              outlineSlot={outlineSlot}
            />
          ) : mode === 'source' ? (
            <SourceView text={view.item.text} />
          ) : (
            <EditableDocument
              view={view}
              actions={actions}
              utcOffsetMinutes={utcOffsetMinutes}
              showThreads={showThreads}
              topicName={topicName}
              onOpenPath={onOpenPath}
            />
          )}
        </div>
        {drawerMode && drawerOpen ? <ThreadDrawer view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} /> : null}
        </div>
      )}
      {diagram ? null : (
        <footer className={editDoc ? 'cwl-work-item-foot cwl-work-item-foot-edit' : 'cwl-work-item-foot'}>
          <span className="cwl-work-item-live">
            <span className="cwl-wil-live" aria-hidden="true" />
            {editDoc ? (
              <span>已保存 · <span data-testid="work-item-revision">r{view.item.revision}</span> · 实时</span>
            ) : (
              <span>实时 · <span data-testid="work-item-revision">r{view.item.revision}</span></span>
            )}
          </span>
          {editDoc && pendingSuggestions > 0 ? (
            <span>主题建议修改 {pendingSuggestions} 处待处理</span>
          ) : null}
          {/* 阈值和批注层共用 RAIL_BELOW，文案不再描述不存在的底部抽屉。 */}
          {mode === 'read' ? <span className="cwl-work-item-foot-hint">栏宽 &lt; {RAIL_BELOW} 时批注收成右侧标记轨</span> : null}
        </footer>
      )}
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
