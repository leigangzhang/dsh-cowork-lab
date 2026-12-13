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
import type { WorkItemKind, WorkItemView } from '../../../src/protocol/index.ts'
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

interface WorkItemTabSettings {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly task: WorkItemTaskRef | null
  readonly topicName: string | null
  readonly topicActive: boolean
  readonly topicTitle: string | null
  readonly onBack: (() => void) | null
  readonly utcOffsetMinutes: number
  readonly initialMode: WorkItemMode
  readonly onOpenPath?: (path: string) => void
}

/** props 的默认值一次算好，组件主体只读结果。 */
function workItemTabSettings(props: WorkItemTabProps): WorkItemTabSettings {
  return {
    view: props.view,
    actions: props.actions ?? null,
    task: props.task ?? null,
    topicName: props.topicName ?? null,
    topicActive: props.topicActive ?? false,
    topicTitle: props.topicTitle ?? null,
    onBack: props.onBack ?? null,
    utcOffsetMinutes: props.utcOffsetMinutes ?? 0,
    initialMode: props.initialMode ?? 'read',
    onOpenPath: props.onOpenPath,
  }
}

interface WorkItemViewFlags {
  readonly diagram: boolean
  readonly canvas: boolean
  readonly editDoc: boolean
  readonly drawerMode: boolean
}

function workItemViewFlags(kind: WorkItemKind, mode: WorkItemMode, width: number): WorkItemViewFlags {
  const diagram = kind === 'diagram'
  const canvas = kind === 'canvas'
  const editDoc = !diagram && !canvas && mode === 'edit'
  // 源码和窄栏编辑旁边没有批注栏：「批注」改为开关右侧的批注列。
  const drawerMode = !diagram && !canvas && (mode === 'source' || (mode === 'edit' && width > 0 && width < WIDE_MIN_PX))
  return { diagram, canvas, editDoc, drawerMode }
}

function workItemDataMode(kind: WorkItemKind, mode: WorkItemMode): string {
  return kind === 'diagram' ? 'diagram' : kind === 'canvas' ? 'canvas' : mode
}

function threadsState(showThreads: boolean): string {
  return showThreads ? 'shown' : 'hidden'
}

interface EditHeadProps {
  readonly view: WorkItemView
  readonly onBack: (() => void) | null
  readonly topicName: string | null
  readonly topicActive: boolean
}

/** 编辑态的标签头左半：返回、标题、路径、主题正在修改徽标。 */
function EditHead(props: EditHeadProps): ReactElement {
  return (
    <div className="cwl-wi-edit-head-left" data-testid="work-item-crumb">
      <button
        type="button"
        className="cwl-wi-back"
        aria-label="返回工作项列表"
        disabled={props.onBack === null}
        title={props.onBack === null ? '当前为独立视图' : '返回工作项列表'}
        onClick={props.onBack ?? undefined}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>
      <h1 className="cwl-wi-edit-title">{props.view.item.title}</h1>
      <span className="cwl-work-item-path" data-testid="work-item-path">{props.view.item.path}</span>
      {props.topicName !== null && props.topicActive ? (
        <span className="cwl-wi-edit-badge">
          <span className="cwl-wi-edit-badge-dot" aria-hidden="true" />
          {props.topicName} 正在修改
        </span>
      ) : null}
    </div>
  )
}

interface ModeTabsProps {
  readonly mode: WorkItemMode
  readonly onMode: (mode: WorkItemMode) => void
}

function ModeTabs(props: ModeTabsProps): ReactElement {
  return (
    <div className="cwl-work-item-modes" role="tablist" aria-label="文档视图">
      {WORK_ITEM_MODES.map((entry) => (
        <Button
          key={entry.id}
          role="tab"
          variant="ghost"
          className="cwl-btn cwl-work-item-mode"
          testId={`work-item-mode-${entry.id}`}
          ariaSelected={props.mode === entry.id}
          onClick={() => props.onMode(entry.id)}
        >
          {entry.label}
        </Button>
      ))}
    </div>
  )
}

interface WorkItemHeaderProps {
  readonly view: WorkItemView
  readonly task: WorkItemTaskRef | null
  readonly topicName: string | null
  readonly topicActive: boolean
  readonly mode: WorkItemMode
  readonly onMode: (mode: WorkItemMode) => void
  readonly diagram: boolean
  readonly canvas: boolean
  readonly editDoc: boolean
  readonly drawerMode: boolean
  readonly drawerOpen: boolean
  readonly onToggleDrawer: () => void
  readonly showThreads: boolean
  readonly onToggleThreads: () => void
  readonly outlineSlot: (el: HTMLSpanElement | null) => void
  readonly openThreads: number
  readonly groupedSuggestions: number
  readonly actions: WorkItemActions | null
  readonly confirmed: boolean
  readonly confirming: boolean
  readonly onConfirm: () => void
  readonly onBack: (() => void) | null
}

/** 标签头：阅读/编辑 crumb、模式分段、「批注 N」开关、确认按钮。 */
function WorkItemHeader(props: WorkItemHeaderProps): ReactElement | null {
  if (props.diagram) return null
  return (
    <header className={props.editDoc ? 'cwl-work-item-head cwl-work-item-head-edit' : 'cwl-work-item-head'}>
      {props.editDoc ? (
        <EditHead view={props.view} onBack={props.onBack} topicName={props.topicName} topicActive={props.topicActive} />
      ) : (
        <p className="cwl-work-item-crumb" data-testid="work-item-crumb">
          <span className="cwl-work-item-path" data-testid="work-item-path">{props.view.item.path}</span>{' '}
          <span className="cwl-work-item-crumb-rest">
            {'· 工作项'}
            {props.task === null ? ' · 手动打开' : ` · ${props.view.item.title} ${props.task.taskId}`}
          </span>
        </p>
      )}
      <div className="cwl-work-item-tools">
        {props.mode === 'read' ? <span className="cwl-work-item-outline-slot" ref={props.outlineSlot} /> : null}
        {props.canvas ? null : <ModeTabs mode={props.mode} onMode={props.onMode} />}
        <Button
          variant="secondary"
          className="cwl-btn cwl-work-item-threads"
          testId="work-item-thread-count"
          ariaPressed={props.drawerMode ? props.drawerOpen : props.showThreads}
          onClick={() => {
            if (props.drawerMode) props.onToggleDrawer()
            else props.onToggleThreads()
          }}
        >
          批注 {props.openThreads + (props.groupedSuggestions > 1 ? props.groupedSuggestions : 0)}
        </Button>
        <Button
          variant="primary"
          className="cwl-btn cwl-work-item-confirm"
          testId="work-item-confirm"
          disabled={props.actions === null || props.confirmed || props.confirming}
          onClick={props.onConfirm}
        >
          {props.confirmed ? '已确认' : '确认'}
        </Button>
      </div>
    </header>
  )
}

interface WorkItemFooterProps {
  readonly view: WorkItemView
  readonly mode: WorkItemMode
  readonly editDoc: boolean
  readonly pendingSuggestions: number
  readonly diagram: boolean
}

function WorkItemFooter(props: WorkItemFooterProps): ReactElement | null {
  if (props.diagram) return null
  return (
    <footer className={props.editDoc ? 'cwl-work-item-foot cwl-work-item-foot-edit' : 'cwl-work-item-foot'}>
      <span className="cwl-work-item-live">
        <span className="cwl-wil-live" aria-hidden="true" />
        {props.editDoc ? (
          <span>已保存 · <span data-testid="work-item-revision">r{props.view.item.revision}</span> · 实时</span>
        ) : (
          <span>实时 · <span data-testid="work-item-revision">r{props.view.item.revision}</span></span>
        )}
      </span>
      {props.editDoc && props.pendingSuggestions > 0 ? (
        <span>主题建议修改 {props.pendingSuggestions} 处待处理</span>
      ) : null}
      {/* 阈值和批注层共用 RAIL_BELOW，文案不再描述不存在的底部抽屉。 */}
      {props.mode === 'read' ? <span className="cwl-work-item-foot-hint">栏宽 &lt; {RAIL_BELOW} 时批注收成右侧标记轨</span> : null}
    </footer>
  )
}

interface DiagramBodyProps {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly topicTitle: string | null
  readonly showThreads: boolean
  readonly onToggleThreads: () => void
  readonly utcOffsetMinutes: number
}

function DiagramBody(props: DiagramBodyProps): ReactElement {
  return (
    <div className="cwl-work-item-body cwl-work-item-body-diagram" data-testid="work-item-body">
      <DiagramView
        view={props.view}
        actions={props.actions}
        topicTitle={props.topicTitle}
        showThreads={props.showThreads}
        onToggleThreads={props.onToggleThreads}
        utcOffsetMinutes={props.utcOffsetMinutes}
      />
    </div>
  )
}

interface CanvasBodyProps {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly task: WorkItemTaskRef | null
  readonly utcOffsetMinutes: number
  readonly openThreads: number
  readonly confirmed: boolean
  readonly confirming: boolean
  readonly confirmError: string | null
  readonly onConfirm: () => void
  readonly onBack: (() => void) | null
}

function CanvasBody(props: CanvasBodyProps): ReactElement {
  return (
    <div className="cwl-work-item-body cwl-work-item-body-canvas" data-testid="work-item-body">
      <CanvasView
        view={props.view}
        actions={props.actions}
        task={props.task}
        utcOffsetMinutes={props.utcOffsetMinutes}
        openThreads={props.openThreads}
        confirmed={props.confirmed}
        confirming={props.confirming}
        confirmError={props.confirmError}
        onConfirm={props.onConfirm}
        onBack={props.onBack}
      />
    </div>
  )
}

interface DocumentBodyProps {
  readonly mode: WorkItemMode
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
  readonly onOpenPath?: (path: string) => void
  readonly topicName: string | null
  readonly showThreads: boolean
  readonly onShowThreads: () => void
  readonly outlineSlot: HTMLSpanElement | null
  readonly editDoc: boolean
  readonly drawerMode: boolean
  readonly drawerOpen: boolean
}

function DocumentBody(props: DocumentBodyProps): ReactElement {
  return (
    <div className="cwl-work-item-split">
      <div className={props.editDoc ? 'cwl-work-item-body cwl-work-item-body-edit' : 'cwl-work-item-body'} data-testid="work-item-body">
        {props.mode === 'read' ? (
          <AnnotatedDocument
            view={props.view}
            actions={props.actions}
            utcOffsetMinutes={props.utcOffsetMinutes}
            onOpenPath={props.onOpenPath}
            showThreads={props.showThreads}
            onShowThreads={props.onShowThreads}
            outlineSlot={props.outlineSlot}
          />
        ) : props.mode === 'source' ? (
          <SourceView text={props.view.item.text} />
        ) : (
          <EditableDocument
            view={props.view}
            actions={props.actions}
            utcOffsetMinutes={props.utcOffsetMinutes}
            showThreads={props.showThreads}
            topicName={props.topicName}
            onOpenPath={props.onOpenPath}
          />
        )}
      </div>
      {props.drawerMode && props.drawerOpen ? (
        <ThreadDrawer view={props.view} actions={props.actions} utcOffsetMinutes={props.utcOffsetMinutes} />
      ) : null}
    </div>
  )
}

interface WorkItemErrorProps {
  readonly error: string | null
}

function WorkItemError(props: WorkItemErrorProps): ReactElement | null {
  if (props.error === null) return null
  return <p className="cwl-work-item-error" role="alert" data-testid="work-item-error">{props.error}</p>
}

export function WorkItemTab(props: WorkItemTabProps): ReactElement {
  const settings = workItemTabSettings(props)
  const [mode, setMode] = useState<WorkItemMode>(settings.initialMode)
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
  const pendingSuggestions = settings.view.suggestions.filter((suggestion) => suggestion.status === 'open').length
    + settings.view.elementSuggestions.filter((suggestion) => suggestion.status === 'open').length
  const openThreads = settings.view.threads.filter((thread) => !thread.resolved).length
  // 同一批注下有多条建议并进汇总卡时，批注按钮把它们一起计数（设计稿的「批注 3」= 1 条批注 + 2 处建议）。
  const groupedSuggestions = settings.view.suggestions.filter((suggestion) => suggestion.threadId !== null && suggestion.status === 'open').length
  const { diagram, canvas, editDoc, drawerMode } = workItemViewFlags(settings.view.item.kind, mode, width)
  const confirmed = settings.view.confirmedRevision === settings.view.item.revision

  const confirm = (): void => {
    if (settings.actions === null || confirmed || confirming) return
    setConfirming(true)
    setError(null)
    settings.actions.confirm(settings.view.item.revision).then(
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
        data-threads={threadsState(showThreads)}
        data-suggestions={pendingSuggestions}
      >
        <CanvasBody
          view={settings.view}
          actions={settings.actions}
          task={settings.task}
          utcOffsetMinutes={settings.utcOffsetMinutes}
          openThreads={openThreads}
          confirmed={confirmed}
          confirming={confirming}
          confirmError={error}
          onConfirm={confirm}
          onBack={settings.onBack}
        />
      </section>
    )
  }

  return (
    <section
      ref={sectionRef}
      className="cwl-work-item"
      data-testid="work-item-tab"
      data-mode={workItemDataMode(settings.view.item.kind, mode)}
      data-threads={threadsState(showThreads)}
      data-suggestions={pendingSuggestions}
    >
      <WorkItemHeader
        view={settings.view}
        task={settings.task}
        topicName={settings.topicName}
        topicActive={settings.topicActive}
        mode={mode}
        onMode={setMode}
        diagram={diagram}
        canvas={canvas}
        editDoc={editDoc}
        drawerMode={drawerMode}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((value) => !value)}
        showThreads={showThreads}
        onToggleThreads={() => setShowThreads((value) => !value)}
        outlineSlot={setOutlineSlot}
        openThreads={openThreads}
        groupedSuggestions={groupedSuggestions}
        actions={settings.actions}
        confirmed={confirmed}
        confirming={confirming}
        onConfirm={confirm}
        onBack={settings.onBack}
      />
      <WorkItemError error={error} />
      {diagram ? (
        <DiagramBody
          view={settings.view}
          actions={settings.actions}
          topicTitle={settings.topicTitle}
          showThreads={showThreads}
          onToggleThreads={() => setShowThreads((value) => !value)}
          utcOffsetMinutes={settings.utcOffsetMinutes}
        />
      ) : (
        <DocumentBody
          mode={mode}
          view={settings.view}
          actions={settings.actions}
          utcOffsetMinutes={settings.utcOffsetMinutes}
          onOpenPath={settings.onOpenPath}
          topicName={settings.topicName}
          showThreads={showThreads}
          onShowThreads={() => setShowThreads(true)}
          outlineSlot={outlineSlot}
          editDoc={editDoc}
          drawerMode={drawerMode}
          drawerOpen={drawerOpen}
        />
      )}
      <WorkItemFooter
        view={settings.view}
        mode={mode}
        editDoc={editDoc}
        pendingSuggestions={pendingSuggestions}
        diagram={diagram}
      />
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
