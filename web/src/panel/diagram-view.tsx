/**
 * 图表工作项（P6，T-0039；T-0050 源码可编辑；按 Diagram.dc.html 对齐布局与样式）：预览 / 分栏 / 源码。
 *
 * - 头部：返回按钮、标题、文件路径、图表类型胶囊、三段视图切换（预览 / 分栏 / 源码）、「批注 N」开关。
 * - 左栏源码：CodeMirror（Mermaid 语法高亮，可编辑），待处理建议行淡绿底；输入停顿 300ms 重渲染预览。
 *   未保存时出现「保存 / 放弃」，保存走 workItemActions.revise；版本落后只报错，不自动覆盖。
 * - 中栏预览：Pele `render(source, { links: false, images: false, idPrefix })` 出 SVG；颜色经
 *   `--pele-*` 变量接 `--cwk-*` / `--cwl-*` token。工具条提供缩放 / 适应 / 导出 / 转为画布；
 *   渲染失败保留上一次成功的 SVG（降低不透明度）。
 * - 右栏批注：锚定到节点的讨论串卡片 + 待处理建议卡片（接受 / 拒绝）。宽屏（≥ 960px）居右，窄屏折到下方。
 * - 双向定位：点 SVG 的 data-id 元素 → 源码滚到 defineLine 并高亮全部 lines；光标所在行 → 高亮 SVG 元素。
 *
 * 核心的 `diagramSourceMap` / `elementsAtLine` / `resolveDiagramElement` 是唯一的源码映射来源，
 * 这里不另解析 Mermaid。
 */
import {
  EditorState,
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Extension,
} from '@codemirror/state'
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutterLineClass,
  highlightActiveLine,
  highlightActiveLineGutter,
  lineNumberMarkers,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view'
import { PeleError, render } from 'pele'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type MutableRefObject,
  type PointerEvent,
  type ReactElement,
  type WheelEvent,
} from 'react'
import type { AnnotationThread, Suggestion, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import {
  diagramSourceMap,
  elementsAtLine,
  resolveDiagramElement,
  suggestionSegments,
  WorkItemError,
  type DiagramElement,
} from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { AttachmentList, AttachmentTray, useAttachments } from './comment-attachments.tsx'
import { CommentInput } from './comment-input.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { formatClock } from './plan-view-data.ts'
import { mermaidToCanvasScene } from './diagram-to-canvas.ts'
import { openWorkItem } from '../host/host-sim.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'
import { mermaid } from './mermaid-language.ts'

export const DIAGRAM_VIEW_MODES = [
  { id: 'preview', label: '预览' },
  { id: 'split', label: '分栏' },
  { id: 'source', label: '源码' },
] as const
export type DiagramViewMode = (typeof DIAGRAM_VIEW_MODES)[number]['id']

/** 分栏的宽屏阈值；窄于它默认预览。 */
const SPLIT_MIN_WIDTH = 1200
/** 右侧批注栏并排显示的最小宽度；窄于它折到下方，避免挤扁预览区。 */
const ASIDE_SIDE_MIN_WIDTH = 960
const SOURCE_ID_PREFIX = 'cwl-dg-'
/** 编辑源码时预览的防抖；输入停顿后再渲染，避免每敲一个字符都重排 SVG。 */
const PREVIEW_DEBOUNCE_MS = 300
const ZOOM_MIN = 0.25
const ZOOM_MAX = 3
const ZOOM_STEP = 0.1

const AUTHOR_LABEL: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '主题', master: '主控' }
const AUTHOR_BADGE: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '题', master: '主' }
const KIND_LABEL: Readonly<Record<DiagramElement['kind'], string>> = {
  node: '节点',
  cluster: '分组',
  edge: '连线',
  participant: '参与者',
}

function diagramTypeLabel(type: string | undefined): string {
  switch (type) {
    case 'flowchart':
    case 'graph':
      return '流程图'
    case 'sequence':
    case 'sequenceDiagram':
      return '时序图'
    case 'er':
    case 'erDiagram':
      return 'ER 图'
    case 'class':
    case 'classDiagram':
      return '类图'
    case 'state':
    case 'stateDiagram':
      return '状态图'
    default:
      return '流程图'
  }
}

type RenderFailure = {
  readonly ok: false
  readonly line: number
  readonly column: number
  readonly message: string
}

type RenderState =
  | { readonly ok: true; readonly svg: string; readonly type: string }
  | RenderFailure

/** Pele 只认字母、数字、- 和 _ 组成的 id 前缀。 */
function idPrefixOf(raw: string): string {
  const safe = raw.replace(/[^A-Za-z0-9_-]/g, '')
  return safe === '' ? SOURCE_ID_PREFIX : `${SOURCE_ID_PREFIX}${safe}`
}

/** 检测源码中首个未闭合方括号的行号（1 起）；无则返回 0。 */
function findUnclosedBracketLine(source: string): number {
  const lines = source.split('\n')
  for (let index = 0; index < lines.length; index++) {
    let depth = 0
    for (const ch of lines[index] ?? '') {
      if (ch === '[') depth++
      else if (ch === ']' && depth > 0) depth--
    }
    if (depth > 0) return index + 1
  }
  return 0
}

function renderDiagram(source: string, idPrefix: string): RenderState {
  try {
    const result = render(source, { links: false, images: false, idPrefix })
    return { ok: true, svg: result.svg, type: result.type }
  } catch (error) {
    if (error instanceof PeleError) {
      if (error.message.includes("got '$end'")) {
        const unclosedLine = findUnclosedBracketLine(source)
        if (unclosedLine > 0) {
          return { ok: false, line: unclosedLine, column: 0, message: '方括号未闭合' }
        }
      }
      const lines = error.message.split('\n')
      const detail = lines.find((line) => line.startsWith('Expecting')) ?? lines[0] ?? '无法解析'
      return { ok: false, line: error.line, column: error.column, message: detail }
    }
    return {
      ok: false,
      line: 0,
      column: 0,
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

/** 首次打开即含尾部语法错误时，退回渲染最长有效前缀，避免预览区空白。 */
export function renderValidPrefix(
  source: string,
  idPrefix: string,
): { readonly svg: string; readonly type: string } | null {
  const lines = source.split('\n')
  for (let end = lines.length - 1; end >= 2; end--) {
    const prefix = lines.slice(0, end).join('\n')
    const attempt = renderDiagram(prefix, idPrefix)
    if (attempt.ok) return { svg: attempt.svg, type: attempt.type }
  }
  return null
}

function failureText(failure: RenderFailure): string {
  if (failure.line <= 0) return `图表无法渲染：${failure.message}`
  const position = failure.column > 0
    ? `第 ${failure.line} 行第 ${failure.column} 列`
    : `第 ${failure.line} 行`
  return `${position}：${failure.message}`
}

/** 保存源码失败时的文案；版本落后不自动覆盖，提示用户放弃或复制。 */
function saveErrorText(reason: unknown): string {
  if (reason instanceof WorkItemError && reason.code === 'stale_revision') {
    return '文档已被修改，请先放弃或复制你的改动'
  }
  return workItemErrorText(reason)
}

/** 从待处理建议的 anchor 找出对应的源码行号，供左栏淡绿底高亮。 */
function suggestionLineNumbers(text: string, suggestions: readonly Suggestion[]): readonly number[] {
  const result: number[] = []
  for (const suggestion of suggestions) {
    if (suggestion.status !== 'open') continue
    const quote = suggestion.anchor.quote
    if (quote === '') continue
    const index = text.indexOf(quote)
    if (index < 0) continue
    const startLine = text.slice(0, index).split('\n').length
    const span = quote.split('\n').length
    for (let offset = 0; offset < span; offset++) result.push(startLine + offset)
  }
  return result
}

/** 源码行高亮：只由选中的元素（或错误行）驱动。 */
const setSourceHighlight = StateEffect.define<readonly number[]>()
/** 待处理建议所在行（淡绿底）。 */
const setSuggestionHighlight = StateEffect.define<readonly number[]>()

function buildLineDecorations(
  doc: EditorState['doc'],
  lines: readonly number[],
  className: string,
): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  const unique = [...new Set(lines)]
    .filter((line) => Number.isInteger(line) && line >= 1 && line <= doc.lines)
    .sort((left, right) => left - right)
  for (const lineNumber of unique) {
    const line = doc.line(lineNumber)
    builder.add(line.from, line.from, Decoration.line({ class: className }))
  }
  return builder.finish()
}

const sourceHighlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setSourceHighlight)) {
        next = buildLineDecorations(transaction.state.doc, effect.value, 'cwl-diagram-src-hl')
      }
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field),
})

const suggestionHighlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setSuggestionHighlight)) {
        next = buildLineDecorations(transaction.state.doc, effect.value, 'cwl-diagram-src-suggest')
      }
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field),
})

class AddLineMarker extends GutterMarker {
  override toDOM(): Node {
    const span = document.createElement('span')
    span.className = 'cwl-diagram-gutter-add'
    span.textContent = '+'
    return span
  }
}

class SuggestGutterLineMarker extends GutterMarker {
  override elementClass = 'cwl-diagram-src-suggest'
}

const addLineMarker = new AddLineMarker()
const suggestGutterLineMarker = new SuggestGutterLineMarker()

const suggestionGutterField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(markers, transaction) {
    let next = markers.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setSuggestionHighlight)) {
        const builder = new RangeSetBuilder<GutterMarker>()
        const unique = [...new Set(effect.value)]
          .filter((line) => Number.isInteger(line) && line >= 1 && line <= transaction.state.doc.lines)
          .sort((left, right) => left - right)
        for (const lineNumber of unique) {
          const line = transaction.state.doc.line(lineNumber)
          builder.add(line.from, line.from, addLineMarker)
        }
        next = builder.finish()
      }
    }
    return next
  },
  provide: (field) => lineNumberMarkers.from(field),
})

const suggestionGutterBgField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(markers, transaction) {
    let next = markers.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setSuggestionHighlight)) {
        const builder = new RangeSetBuilder<GutterMarker>()
        const unique = [...new Set(effect.value)]
          .filter((line) => Number.isInteger(line) && line >= 1 && line <= transaction.state.doc.lines)
          .sort((left, right) => left - right)
        for (const lineNumber of unique) {
          const line = transaction.state.doc.line(lineNumber)
          builder.add(line.from, line.from, suggestGutterLineMarker)
        }
        next = builder.finish()
      }
    }
    return next
  },
  provide: (field) => gutterLineClass.from(field),
})

function buildLineTestIds(doc: EditorState['doc']): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (let lineNumber = 1; lineNumber <= doc.lines; lineNumber++) {
    const line = doc.line(lineNumber)
    builder.add(
      line.from,
      line.from,
      Decoration.line({ attributes: { 'data-testid': `diagram-source-line-${lineNumber}` } }),
    )
  }
  return builder.finish()
}

const lineTestIdField = StateField.define<DecorationSet>({
  create: (state) => buildLineTestIds(state.doc),
  update(decorations, transaction) {
    return transaction.docChanged ? buildLineTestIds(transaction.state.doc) : decorations
  },
  provide: (field) => EditorView.decorations.from(field),
})

const SOURCE_THEME: Extension = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--cwk-ink)',
    backgroundColor: 'transparent',
    fontSize: '13px',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    lineHeight: '24px',
    overflow: 'auto',
  },
  '.cm-content': { padding: '8px 0', caretColor: 'var(--cwk-accent)' },
  '.cm-line': { padding: '0 12px' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: 'var(--cwl-dot-idle)',
    border: 'none',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    minWidth: '32px',
    padding: '0 0 0 12px',
    boxSizing: 'border-box',
    textAlign: 'right',
  },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-activeLine': {
    backgroundColor: 'var(--cwk-accentSoft)',
  },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--cwl-dot-idle)' },
  '&.cm-focused .cm-activeLineGutter': {
    backgroundColor: 'var(--cwk-accentSoft)',
    boxShadow: 'inset 3px 0 0 var(--cwk-accent)',
    color: 'var(--cwl-dot-idle)',
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--cwk-accentSoft)',
  },
})

export interface DiagramViewProps {
  readonly view: WorkItemView
  /** null：只读（没有接上命令）。 */
  readonly actions: WorkItemActions | null
  readonly topicTitle?: string | null
  readonly showThreads?: boolean
  readonly onToggleThreads?: () => void
  readonly utcOffsetMinutes: number
}

export function DiagramView({
  view,
  actions,
  topicTitle = null,
  showThreads = true,
  onToggleThreads,
  utcOffsetMinutes,
}: DiagramViewProps): ReactElement {
  const diagram = useDiagramController({
    view,
    actions,
    topicTitle,
    showThreads,
    onToggleThreads,
    utcOffsetMinutes,
  })
  return (
    <section
      className="cwl-diagram"
      data-testid="diagram-view"
      data-mode={diagram.mode}
      data-aside={diagram.asideMode}
      ref={diagram.sectionRef}
      aria-label="图表查看器"
    >
      <DiagramHeader {...diagram.header} />
      <DiagramConvertError message={diagram.convertError} />
      <div className="cwl-diagram-workspace" data-mode={diagram.mode}>
        <DiagramSourcePane {...diagram.sourcePane} />
        <DiagramPreviewPane {...diagram.previewPane} />
        {diagram.showThreads ? <DiagramAside {...diagram.aside} /> : null}
      </div>
    </section>
  )
}

type DiagramControllerProps = {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly topicTitle: string | null
  readonly showThreads: boolean
  readonly onToggleThreads: (() => void) | undefined
  readonly utcOffsetMinutes: number
}

type RenderedDiagram = { readonly svg: string; readonly type: string }

type DiagramHeaderModel = {
  readonly title: string
  readonly path: string
  readonly typeLabel: string
  readonly mode: DiagramViewMode
  readonly asideCount: number
  readonly showThreads: boolean
  readonly onChooseMode: (mode: DiagramViewMode) => void
  readonly onToggleThreads: (() => void) | undefined
}

type DiagramSourceBarModel = {
  readonly dirty: boolean
  readonly saving: boolean
  readonly savedRevision: number | null
  readonly openSuggestions: number
  readonly onSave: () => void
  readonly onDiscard: () => void
}

type DiagramSourcePaneModel = {
  readonly mode: DiagramViewMode
  readonly revision: number
  readonly hasActions: boolean
  readonly dirty: boolean
  readonly saving: boolean
  readonly savedRevision: number | null
  readonly openSuggestions: number
  readonly saveError: string | null
  readonly errorBanner: ReactElement
  readonly sourceHostRef: MutableRefObject<HTMLDivElement | null>
  readonly onSave: () => void
  readonly onDiscard: () => void
}

type DiagramPreviewToolbarModel = {
  readonly zoom: number
  readonly exportDisabled: boolean
  readonly convertDisabled: boolean
  readonly convertTitle: string
  readonly converting: boolean
  readonly onZoomOut: () => void
  readonly onZoomIn: () => void
  readonly onResetView: () => void
  readonly onExport: () => void
  readonly onConvert: () => void
}

type DiagramCanvasModel = {
  readonly svgHostRef: MutableRefObject<HTMLDivElement | null>
  readonly zoom: number
  readonly pan: { readonly x: number; readonly y: number }
  readonly threadsByElement: ReadonlyMap<string, readonly AnnotationThread[]>
  readonly dots: ReadonlyMap<string, { readonly left: number; readonly top: number }>
  readonly openElementId: string | null
  readonly empty: boolean
  readonly onSvgClick: (event: MouseEvent<HTMLDivElement>) => void
  readonly onToggleElement: (elementId: string) => void
}

type DiagramPreviewPaneModel = {
  readonly mode: DiagramViewMode
  readonly stale: boolean
  readonly selected: DiagramElement | null
  readonly annotateDisabled: boolean
  readonly onAnnotate: (element: DiagramElement) => void
  readonly errorBanner: ReactElement
  readonly onWheel: (event: WheelEvent<HTMLDivElement>) => void
  readonly onPointerDown: (event: PointerEvent<HTMLDivElement>) => void
  readonly onPointerMove: (event: PointerEvent<HTMLDivElement>) => void
  readonly onPointerUp: (event: PointerEvent<HTMLDivElement>) => void
  readonly toolbar: DiagramPreviewToolbarModel
  readonly canvas: DiagramCanvasModel
}

type DiagramThreadsListModel = {
  readonly threads: readonly AnnotationThread[]
  readonly activeThreadId: string | null
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}

type DiagramSuggestionsListModel = {
  readonly suggestions: readonly Suggestion[]
  readonly conflicts: readonly string[]
  readonly stale: readonly string[]
  readonly topicTitle: string | null
  readonly actions: WorkItemActions | null
}

type DiagramAsideModel = {
  readonly openElementId: string | null
  readonly draftElement: DiagramElement | null
  readonly draftBody: string
  readonly att: ReturnType<typeof useAttachments>
  readonly busy: boolean
  readonly actionError: string | null
  readonly onBodyChange: (value: string) => void
  readonly onSubmit: () => void
  readonly onCancel: () => void
  readonly onCloseThreads: () => void
  readonly threadsList: DiagramThreadsListModel
  readonly suggestionsList: DiagramSuggestionsListModel
}

type DiagramViewModel = {
  readonly mode: DiagramViewMode
  readonly asideMode: 'side' | 'stack'
  readonly sectionRef: MutableRefObject<HTMLElement | null>
  readonly showThreads: boolean
  readonly convertError: string | null
  readonly header: DiagramHeaderModel
  readonly sourcePane: DiagramSourcePaneModel
  readonly previewPane: DiagramPreviewPaneModel
  readonly aside: DiagramAsideModel
}

function useDiagramController(props: DiagramControllerProps): DiagramViewModel {
  const layout = useDiagramLayout()
  const handle = useDiagramEditorHandle()
  const draft = useDiagramDraft(props.view.item)
  const selection = useDiagramSelection({
    revision: props.view.item.revision,
    actions: props.actions,
    map: draft.map,
    showThreads: props.showThreads,
    onToggleThreads: props.onToggleThreads,
  })
  const derived = useDiagramDerived({
    view: props.view,
    draft: draft.draft,
    openElementId: selection.openElementId,
  })
  const saving = useDiagramSaving({
    item: props.view.item,
    actions: props.actions,
    draft: draft.draft,
    savedText: draft.savedText,
    setDraft: draft.setDraft,
    setSavedText: draft.setSavedText,
    setPreviewSource: draft.setPreviewSource,
    editorRef: handle.editorRef,
  })
  const rendering = useDiagramRendering({
    previewSource: draft.previewSource,
    idPrefix: draft.idPrefix,
    map: draft.map,
    highlightIds: selection.highlightIds,
    suggestLines: derived.suggestLines,
    chooseMode: layout.chooseMode,
    setHighlightIds: selection.setHighlightIds,
    setSourceLines: selection.setSourceLines,
    setScrollLine: selection.setScrollLine,
  })
  useDiagramEditor({
    item: props.view.item,
    actions: props.actions,
    draft: draft.draft,
    setDraft: draft.setDraft,
    previewSource: draft.previewSource,
    setSavedText: draft.setSavedText,
    setPreviewSource: draft.setPreviewSource,
    setSavedRevision: saving.setSavedRevision,
    setSaveError: saving.setSaveError,
    savedTextRef: saving.savedTextRef,
    baseRevisionRef: saving.baseRevisionRef,
    editorRef: handle.editorRef,
    sourceHostRef: handle.sourceHostRef,
    sourceLines: selection.sourceLines,
    scrollLine: selection.scrollLine,
    suggestLines: derived.suggestLines,
    mode: layout.mode,
    onEditorTextRef: selection.onEditorTextRef,
  })
  const viewport = useDiagramViewport({
    itemTitle: props.view.item.title,
    markup: rendering.markup,
    svgHostRef: rendering.svgHostRef,
    threadsByElement: derived.threadsByElement,
    map: draft.map,
    mode: layout.mode,
    showThreads: props.showThreads,
    wideAside: layout.wideAside,
  })
  const convert = useDiagramConvert({ item: props.view.item, actions: props.actions })
  const hasActions = props.actions !== null
  const errorBanner = (
    <DiagramErrorBanner attempt={rendering.attempt} stale={rendering.stale} onJump={rendering.jumpToError} />
  )
  return {
    mode: layout.mode,
    asideMode: layout.asideMode,
    sectionRef: layout.sectionRef,
    showThreads: props.showThreads,
    convertError: convert.convertError,
    header: {
      title: props.view.item.title,
      path: props.view.item.path,
      typeLabel: diagramTypeLabel(rendering.shown?.type),
      mode: layout.mode,
      asideCount: derived.asideCount,
      showThreads: props.showThreads,
      onChooseMode: layout.chooseMode,
      onToggleThreads: props.onToggleThreads,
    },
    sourcePane: {
      mode: layout.mode,
      revision: props.view.item.revision,
      hasActions,
      dirty: saving.dirty,
      saving: saving.saving,
      savedRevision: saving.savedRevision,
      openSuggestions: derived.openSuggestions,
      saveError: saving.saveError,
      errorBanner,
      sourceHostRef: handle.sourceHostRef,
      onSave: saving.save,
      onDiscard: saving.discard,
    },
    previewPane: {
      mode: layout.mode,
      stale: rendering.stale,
      selected: selection.selected,
      annotateDisabled: !hasActions,
      onAnnotate: selection.annotateElement,
      errorBanner,
      onWheel: viewport.onCanvasWheel,
      onPointerDown: viewport.onCanvasPointerDown,
      onPointerMove: viewport.onCanvasPointerMove,
      onPointerUp: viewport.onCanvasPointerUp,
      toolbar: {
        zoom: viewport.zoom,
        exportDisabled: rendering.markup === '',
        convertDisabled: convertDisabled(hasActions, convert.converting, saving.dirty, rendering.attempt.ok),
        convertTitle: convertTitle(saving.dirty, rendering.attempt.ok),
        converting: convert.converting,
        onZoomOut: () => viewport.adjustZoom(-ZOOM_STEP),
        onZoomIn: () => viewport.adjustZoom(ZOOM_STEP),
        onResetView: viewport.resetView,
        onExport: viewport.exportSvg,
        onConvert: convert.convert,
      },
      canvas: {
        svgHostRef: rendering.svgHostRef,
        zoom: viewport.zoom,
        pan: viewport.pan,
        threadsByElement: derived.threadsByElement,
        dots: viewport.dots,
        openElementId: selection.openElementId,
        empty: rendering.shown === null,
        onSvgClick: selection.onSvgClick,
        onToggleElement: selection.toggleElement,
      },
    },
    aside: {
      openElementId: selection.openElementId,
      draftElement: selection.draftElement,
      draftBody: selection.draftBody,
      att: selection.draftAtt,
      busy: selection.busy,
      actionError: selection.actionError,
      onBodyChange: selection.setDraftBody,
      onSubmit: selection.submitAnnotation,
      onCancel: selection.cancelCompose,
      onCloseThreads: selection.closeThreads,
      threadsList: {
        threads: props.view.threads,
        activeThreadId: derived.activeThreadId,
        actions: props.actions,
        utcOffsetMinutes: props.utcOffsetMinutes,
      },
      suggestionsList: {
        suggestions: derived.openSuggestionList,
        conflicts: derived.suggestionLayout.conflicts,
        stale: derived.suggestionLayout.stale,
        topicTitle: props.topicTitle,
        actions: props.actions,
      },
    },
  }
}

function useDiagramLayout(): {
  readonly mode: DiagramViewMode
  readonly wideAside: boolean
  readonly asideMode: 'side' | 'stack'
  readonly sectionRef: MutableRefObject<HTMLElement | null>
  readonly chooseMode: (mode: DiagramViewMode) => void
} {
  const [mode, setMode] = useState<DiagramViewMode>('preview')
  const [wideAside, setWideAside] = useState(true)
  const sectionRef = useRef<HTMLElement | null>(null)
  const modeChosenRef = useRef(false)

  // 「宽屏默认分栏」按工作项面板自己的宽度判断；宿主把标签放宽到 ≥1200px 时自动切分栏。
  useLayoutEffect(() => {
    const section = sectionRef.current
    if (section === null) return undefined
    const measure = (): void => {
      const width = section.clientWidth
      setWideAside(width >= ASIDE_SIDE_MIN_WIDTH)
      if (modeChosenRef.current) return
      setMode(width >= SPLIT_MIN_WIDTH ? 'split' : 'preview')
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  const chooseMode = (next: DiagramViewMode): void => {
    modeChosenRef.current = true
    setMode(next)
  }
  return { mode, wideAside, asideMode: wideAside ? 'side' : 'stack', sectionRef, chooseMode }
}

function useDiagramEditorHandle(): {
  readonly editorRef: MutableRefObject<EditorView | null>
  readonly sourceHostRef: MutableRefObject<HTMLDivElement | null>
} {
  const editorRef = useRef<EditorView | null>(null)
  const sourceHostRef = useRef<HTMLDivElement | null>(null)
  return { editorRef, sourceHostRef }
}

function useDiagramDraft(item: WorkItemView['item']): {
  readonly idPrefix: string
  readonly draft: string
  readonly setDraft: (value: string) => void
  readonly savedText: string
  readonly setSavedText: (value: string) => void
  readonly previewSource: string
  readonly setPreviewSource: (value: string) => void
  readonly map: ReturnType<typeof diagramSourceMap>
} {
  const rawId = useId()
  const idPrefix = useMemo(() => idPrefixOf(rawId), [rawId])
  // 草稿与已保存文本分开：编辑器里改的是 draft，item.text 只在保存 / 外部更新后变。
  const [draft, setDraft] = useState(item.text)
  const [savedText, setSavedText] = useState(item.text)
  const [previewSource, setPreviewSource] = useState(item.text)
  const map = useMemo(() => diagramSourceMap(draft), [draft])
  return { idPrefix, draft, setDraft, savedText, setSavedText, previewSource, setPreviewSource, map }
}

function useDiagramSelection(props: {
  readonly revision: number
  readonly actions: WorkItemActions | null
  readonly map: ReturnType<typeof diagramSourceMap>
  readonly showThreads: boolean
  readonly onToggleThreads: (() => void) | undefined
}): {
  readonly selectedId: string | null
  readonly selected: DiagramElement | null
  readonly highlightIds: readonly string[]
  readonly setHighlightIds: (value: readonly string[]) => void
  readonly sourceLines: readonly number[]
  readonly setSourceLines: (value: readonly number[]) => void
  readonly scrollLine: number | null
  readonly setScrollLine: (value: number | null) => void
  readonly openElementId: string | null
  readonly draftElement: DiagramElement | null
  readonly draftBody: string
  readonly setDraftBody: (value: string) => void
  readonly draftAtt: ReturnType<typeof useAttachments>
  readonly busy: boolean
  readonly actionError: string | null
  readonly onEditorTextRef: MutableRefObject<(text: string, line: number) => void>
  readonly onSvgClick: (event: MouseEvent<HTMLDivElement>) => void
  readonly annotateElement: (element: DiagramElement) => void
  readonly toggleElement: (elementId: string) => void
  readonly cancelCompose: () => void
  readonly closeThreads: () => void
  readonly submitAnnotation: () => void
} {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [highlightIds, setHighlightIds] = useState<readonly string[]>([])
  const [sourceLines, setSourceLines] = useState<readonly number[]>([])
  const [scrollLine, setScrollLine] = useState<number | null>(null)
  const [openElementId, setOpenElementId] = useState<string | null>(null)
  const [draftElement, setDraftElement] = useState<DiagramElement | null>(null)
  const [draftBody, setDraftBody] = useState('')
  const draftAtt = useAttachments()
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const onEditorText = (text: string, line: number): void => {
    const ids = elementsAtLine(diagramSourceMap(text), line)
    setHighlightIds(ids)
    setSelectedId(ids.length === 1 ? ids[0] ?? null : null)
    setSourceLines([])
    setScrollLine(null)
  }
  const onEditorTextRef = useRef(onEditorText)
  onEditorTextRef.current = onEditorText

  const selectElement = (element: DiagramElement): void => {
    setSelectedId(element.elementId)
    setHighlightIds([element.elementId])
    setSourceLines(element.lines)
    setScrollLine(element.defineLine)
    setDraftElement(null)
    setDraftBody('')
    setActionError(null)
  }

  const onSvgClick = (event: MouseEvent<HTMLDivElement>): void => {
    const target = event.target
    if (!(target instanceof Element)) return
    const node = target.closest('[data-id]')
    if (!(node instanceof Element)) {
      setSelectedId(null)
      setHighlightIds([])
      setSourceLines([])
      setScrollLine(null)
      return
    }
    const dataId = node.getAttribute('data-id')
    if (dataId === null) return
    const element = resolveDiagramElement(props.map, dataId)
    if (element !== null) selectElement(element)
  }

  const annotateElement = (element: DiagramElement): void => {
    setDraftElement(element)
    setDraftBody('')
    setActionError(null)
    if (!props.showThreads) props.onToggleThreads?.()
  }

  const toggleElement = (elementId: string): void => {
    setOpenElementId(openElementId === elementId ? null : elementId)
    if (!props.showThreads) props.onToggleThreads?.()
  }

  const cancelCompose = (): void => {
    setDraftElement(null)
    setDraftBody('')
    setActionError(null)
  }

  const closeThreads = (): void => {
    setOpenElementId(null)
  }

  const submitAnnotation = (): void => {
    const actions = props.actions
    if (draftElement === null || actions === null) return
    const body = draftBody.trim()
    if (draftAtt.reading || (body === '' && draftAtt.list.length === 0)) return
    setBusy(true)
    setActionError(null)
    actions.addElementAnnotation(
      { elementId: draftElement.elementId, label: draftElement.label, revision: props.revision },
      body,
      draftAtt.list,
    ).then(
      () => {
        setBusy(false)
        setDraftElement(null)
        setDraftBody('')
        draftAtt.clear()
      },
      (reason: unknown) => {
        setBusy(false)
        setActionError(workItemErrorText(reason))
      },
    )
  }

  const selected = selectedElement(props.map, selectedId)
  return {
    selectedId,
    selected,
    highlightIds,
    setHighlightIds,
    sourceLines,
    setSourceLines,
    scrollLine,
    setScrollLine,
    openElementId,
    draftElement,
    draftBody,
    setDraftBody,
    draftAtt,
    busy,
    actionError,
    onEditorTextRef,
    onSvgClick,
    annotateElement,
    toggleElement,
    cancelCompose,
    closeThreads,
    submitAnnotation,
  }
}

function useDiagramDerived(props: {
  readonly view: WorkItemView
  readonly draft: string
  readonly openElementId: string | null
}): {
  readonly openSuggestionList: readonly Suggestion[]
  readonly suggestionLayout: ReturnType<typeof suggestionSegments>
  readonly openSuggestions: number
  readonly openThreadCount: number
  readonly asideCount: number
  readonly suggestLines: readonly number[]
  readonly threadsByElement: ReadonlyMap<string, readonly AnnotationThread[]>
  readonly activeThreadId: string | null
} {
  const openSuggestionList = useMemo(
    () => props.view.suggestions.filter((suggestion) => suggestion.status === 'open'),
    [props.view.suggestions],
  )
  const suggestionLayout = useMemo(
    () => suggestionSegments(props.view.item.text, props.view.item.revision, props.view.suggestions),
    [props.view.item.text, props.view.item.revision, props.view.suggestions],
  )
  const openThreadCount = useMemo(
    () => props.view.threads.filter((thread) => !thread.resolved).length,
    [props.view.threads],
  )
  const suggestLines = useMemo(
    () => suggestionLineNumbers(props.draft, openSuggestionList),
    [props.draft, openSuggestionList],
  )
  // 元素批注：按 elementId 分组，SVG 上每个有批注的元素画一个点。
  const threadsByElement = useMemo(() => {
    const grouped = new Map<string, AnnotationThread[]>()
    for (const thread of props.view.threads) {
      const elementId = thread.element?.elementId
      if (elementId === undefined) continue
      const list = grouped.get(elementId)
      if (list === undefined) grouped.set(elementId, [thread])
      else list.push(thread)
    }
    return grouped
  }, [props.view.threads])
  const activeThreadId = useMemo(() => {
    if (props.openElementId !== null) {
      const list = threadsByElement.get(props.openElementId)
      return list?.[0]?.threadId ?? null
    }
    return props.view.threads.find((thread) => !thread.resolved)?.threadId ?? null
  }, [props.openElementId, threadsByElement, props.view.threads])
  const openSuggestions = openSuggestionList.length
  return {
    openSuggestionList,
    suggestionLayout,
    openSuggestions,
    openThreadCount,
    asideCount: openThreadCount + openSuggestions,
    suggestLines,
    threadsByElement,
    activeThreadId,
  }
}

function useDiagramSaving(props: {
  readonly item: WorkItemView['item']
  readonly actions: WorkItemActions | null
  readonly draft: string
  readonly savedText: string
  readonly setDraft: (value: string) => void
  readonly setSavedText: (value: string) => void
  readonly setPreviewSource: (value: string) => void
  readonly editorRef: MutableRefObject<EditorView | null>
}): {
  readonly dirty: boolean
  readonly savedRevision: number | null
  readonly saving: boolean
  readonly saveError: string | null
  readonly save: () => void
  readonly discard: () => void
  readonly savedTextRef: MutableRefObject<string>
  readonly baseRevisionRef: MutableRefObject<number>
  readonly setSavedRevision: (value: number | null) => void
  readonly setSaveError: (value: string | null) => void
} {
  const baseRevisionRef = useRef(props.item.revision)
  const savedTextRef = useRef(props.item.text)
  const [savedRevision, setSavedRevision] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const dirty = props.draft !== props.savedText

  const save = (): void => {
    const actions = props.actions
    if (actions === null || saving || !dirty) return
    setSaving(true)
    setSaveError(null)
    actions.revise(baseRevisionRef.current, props.draft).then(
      (result) => {
        setSaving(false)
        savedTextRef.current = props.draft
        props.setSavedText(props.draft)
        setSavedRevision(result.revision)
        baseRevisionRef.current = result.revision
      },
      (reason: unknown) => {
        setSaving(false)
        setSaveError(saveErrorText(reason))
      },
    )
  }

  const discard = (): void => {
    if (saving) return
    savedTextRef.current = props.item.text
    props.setSavedText(props.item.text)
    props.setDraft(props.item.text)
    props.setPreviewSource(props.item.text)
    setSavedRevision(null)
    setSaveError(null)
    baseRevisionRef.current = props.item.revision
    replaceEditorText(props.editorRef.current, props.item.text)
  }

  return {
    dirty,
    savedRevision,
    saving,
    saveError,
    save,
    discard,
    savedTextRef,
    baseRevisionRef,
    setSavedRevision,
    setSaveError,
  }
}

function useDiagramRendering(props: {
  readonly previewSource: string
  readonly idPrefix: string
  readonly map: ReturnType<typeof diagramSourceMap>
  readonly highlightIds: readonly string[]
  readonly suggestLines: readonly number[]
  readonly chooseMode: (mode: DiagramViewMode) => void
  readonly setHighlightIds: (value: readonly string[]) => void
  readonly setSourceLines: (value: readonly number[]) => void
  readonly setScrollLine: (value: number | null) => void
}): {
  readonly attempt: RenderState
  readonly shown: RenderedDiagram | null
  readonly stale: boolean
  readonly markup: string
  readonly svgHostRef: MutableRefObject<HTMLDivElement | null>
  readonly jumpToError: () => void
} {
  const attempt = useMemo(
    () => renderDiagram(props.previewSource, props.idPrefix),
    [props.previewSource, props.idPrefix],
  )
  const [lastGood, setLastGood] = useState<RenderedDiagram | null>(null)
  const svgHostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (attempt.ok) setLastGood({ svg: attempt.svg, type: attempt.type })
  }, [attempt])

  const fallbackPrefix = useMemo(
    () => renderFallback(attempt, lastGood, props.previewSource, props.idPrefix),
    [attempt.ok, lastGood, props.previewSource, props.idPrefix],
  )
  const displayed = shownState(attempt, lastGood, fallbackPrefix)

  // SVG 只在内容变化时重写；高亮另走一次 DOM 标记，避免每次选中都重建 SVG。
  useLayoutEffect(() => {
    const host = svgHostRef.current
    if (host === null) return
    host.innerHTML = displayed.markup
  }, [displayed.markup])

  useLayoutEffect(() => {
    const host = svgHostRef.current
    if (host === null) return
    const wanted = new Set(props.highlightIds)
    const suggestLineSet = new Set(props.suggestLines)
    for (const node of host.querySelectorAll<SVGElement>('[data-id]')) {
      const dataId = node.getAttribute('data-id')
      if (dataId === null) continue
      const element = resolveDiagramElement(props.map, dataId)
      if (element !== null && wanted.has(element.elementId)) node.setAttribute('data-highlighted', 'true')
      else node.removeAttribute('data-highlighted')
      if (element !== null && suggestLineSet.has(element.defineLine)) node.setAttribute('data-suggested', 'true')
      else node.removeAttribute('data-suggested')
    }
  }, [displayed.markup, props.map, props.highlightIds, props.suggestLines])

  const jumpToError = (): void => {
    if (attempt.ok) return
    props.chooseMode('source')
    props.setHighlightIds(
      attempt.line > 0 ? elementsAtLine(diagramSourceMap(props.previewSource), attempt.line) : [],
    )
    props.setSourceLines(attempt.line > 0 ? [attempt.line] : [])
    props.setScrollLine(attempt.line > 0 ? attempt.line : null)
  }

  return {
    attempt,
    shown: displayed.shown,
    stale: displayed.stale,
    markup: displayed.markup,
    svgHostRef,
    jumpToError,
  }
}

function useDiagramEditor(props: {
  readonly item: WorkItemView['item']
  readonly actions: WorkItemActions | null
  readonly draft: string
  readonly setDraft: (value: string) => void
  readonly previewSource: string
  readonly setSavedText: (value: string) => void
  readonly setPreviewSource: (value: string) => void
  readonly setSavedRevision: (value: number | null) => void
  readonly setSaveError: (value: string | null) => void
  readonly savedTextRef: MutableRefObject<string>
  readonly baseRevisionRef: MutableRefObject<number>
  readonly editorRef: MutableRefObject<EditorView | null>
  readonly sourceHostRef: MutableRefObject<HTMLDivElement | null>
  readonly sourceLines: readonly number[]
  readonly scrollLine: number | null
  readonly suggestLines: readonly number[]
  readonly mode: DiagramViewMode
  readonly onEditorTextRef: MutableRefObject<(text: string, line: number) => void>
}): void {
  const draftRef = useRef(props.draft)
  const sourceLinesRef = useRef(props.sourceLines)
  const scrollLineRef = useRef(props.scrollLine)
  const suggestLinesRef = useRef(props.suggestLines)
  draftRef.current = props.draft
  sourceLinesRef.current = props.sourceLines
  scrollLineRef.current = props.scrollLine
  suggestLinesRef.current = props.suggestLines

  // CodeMirror 建一次：源码可编辑（接上命令时），语法高亮走 mermaid-language。
  useEffect(() => {
    const parent = props.sourceHostRef.current
    if (parent === null) return
    const editable = props.actions !== null
    const state = EditorState.create({
      doc: props.item.text,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        mermaid,
        EditorState.readOnly.of(!editable),
        EditorView.editable.of(editable),
        EditorView.lineWrapping,
        lineTestIdField,
        suggestionHighlightField,
        suggestionGutterField,
        suggestionGutterBgField,
        sourceHighlightField,
        SOURCE_THEME,
        EditorView.contentAttributes.of({
          'aria-label': 'Mermaid 源码',
          'data-testid': 'diagram-source-input',
          spellcheck: 'false',
        }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged && !update.selectionSet) return
          const text = update.state.doc.toString()
          if (update.docChanged) props.setDraft(text)
          const line = update.state.doc.lineAt(update.state.selection.main.head).number
          props.onEditorTextRef.current(text, line)
        }),
      ],
    })
    const editor = new EditorView({ state, parent })
    props.editorRef.current = editor
    editor.dispatch({
      effects: [
        setSourceHighlight.of(sourceLinesRef.current),
        setSuggestionHighlight.of(suggestLinesRef.current),
      ],
    })
    const target = scrollLineRef.current
    if (target !== null) {
      const lineNumber = Math.min(Math.max(target, 1), editor.state.doc.lines)
      editor.dispatch({ effects: EditorView.scrollIntoView(editor.state.doc.line(lineNumber).from, { y: 'start' }) })
    }
    return () => {
      editor.destroy()
      props.editorRef.current = null
    }
  }, [])

  // 外部更新（接受建议 / 别的会话改版）：没有未保存改动时同步编辑器，有草稿时保留草稿，
  // 让保存走 stale_revision 报错，不自动覆盖。
  useEffect(() => {
    if (props.item.text === props.savedTextRef.current) return
    if (draftRef.current !== props.savedTextRef.current) return
    props.savedTextRef.current = props.item.text
    props.setSavedText(props.item.text)
    props.setDraft(props.item.text)
    props.setPreviewSource(props.item.text)
    props.setSavedRevision(null)
    props.setSaveError(null)
    props.baseRevisionRef.current = props.item.revision
    replaceEditorText(props.editorRef.current, props.item.text)
  }, [props.item.text, props.item.revision])

  // 编辑时预览防抖：输入停顿后再用新文本重渲染。
  useEffect(() => {
    if (props.draft === props.previewSource) return undefined
    const timer = window.setTimeout(() => props.setPreviewSource(props.draft), PREVIEW_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [props.draft, props.previewSource])

  // 选中元素 / 错误行变化时，更新源码装饰并滚到目标行。
  useEffect(() => {
    const editor = props.editorRef.current
    if (editor === null) return
    editor.dispatch({ effects: setSourceHighlight.of(props.sourceLines) })
    if (props.scrollLine === null) return
    const lineNumber = Math.min(Math.max(props.scrollLine, 1), editor.state.doc.lines)
    editor.dispatch({ effects: EditorView.scrollIntoView(editor.state.doc.line(lineNumber).from, { y: 'start' }) })
  }, [props.sourceLines, props.scrollLine])

  // 待处理建议行高亮随建议或源码文本更新。
  useEffect(() => {
    const editor = props.editorRef.current
    if (editor === null) return
    editor.dispatch({ effects: setSuggestionHighlight.of(props.suggestLines) })
  }, [props.suggestLines])

  // 从预览切到分栏 / 源码时，CodeMirror 需要重新量一次宽度。
  useEffect(() => {
    if (props.mode !== 'split' && props.mode !== 'source') return
    props.editorRef.current?.requestMeasure()
  }, [props.mode])
}

function useDiagramViewport(props: {
  readonly itemTitle: string
  readonly markup: string
  readonly svgHostRef: MutableRefObject<HTMLDivElement | null>
  readonly threadsByElement: ReadonlyMap<string, readonly AnnotationThread[]>
  readonly map: ReturnType<typeof diagramSourceMap>
  readonly mode: DiagramViewMode
  readonly showThreads: boolean
  readonly wideAside: boolean
}): {
  readonly zoom: number
  readonly pan: { readonly x: number; readonly y: number }
  readonly dots: ReadonlyMap<string, { readonly left: number; readonly top: number }>
  readonly adjustZoom: (delta: number) => void
  readonly resetView: () => void
  readonly exportSvg: () => void
  readonly onCanvasWheel: (event: WheelEvent<HTMLDivElement>) => void
  readonly onCanvasPointerDown: (event: PointerEvent<HTMLDivElement>) => void
  readonly onCanvasPointerMove: (event: PointerEvent<HTMLDivElement>) => void
  readonly onCanvasPointerUp: (event: PointerEvent<HTMLDivElement>) => void
} {
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<{ readonly x: number; readonly y: number }>({ x: 0, y: 0 })
  const dragRef = useRef<{
    readonly pointerId: number
    readonly startX: number
    readonly startY: number
    readonly origX: number
    readonly origY: number
  } | null>(null)

  const adjustZoom = (delta: number): void => {
    setZoom((value) => {
      const next = Math.round((value + delta) * 100) / 100
      return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next))
    })
  }

  const resetView = (): void => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const onCanvasWheel = (event: WheelEvent<HTMLDivElement>): void => {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    adjustZoom(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP)
  }

  const onCanvasPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('[data-id], button, input')) return
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origX: pan.x,
      origY: pan.y,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onCanvasPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    if (drag === null || drag.pointerId !== event.pointerId) return
    setPan({
      x: drag.origX + (event.clientX - drag.startX),
      y: drag.origY + (event.clientY - drag.startY),
    })
  }

  const onCanvasPointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const exportSvg = (): void => {
    if (props.markup === '') return
    const blob = new Blob([props.markup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${props.itemTitle || 'diagram'}.svg`
    link.click()
    URL.revokeObjectURL(url)
  }

  const [dots, setDots] = useState<ReadonlyMap<string, { readonly left: number; readonly top: number }>>(new Map())
  useLayoutEffect(() => {
    const host = props.svgHostRef.current
    if (host === null) return undefined
    const measure = (): void => {
      // 批注点定位在画布里，原点要取画布：host 自己带缩放和平移，拿它当原点点会偏掉。
      const origin = (host.parentElement ?? host).getBoundingClientRect()
      const next = new Map<string, { left: number; top: number }>()
      for (const elementId of props.threadsByElement.keys()) {
        let left = Number.POSITIVE_INFINITY
        let top = Number.POSITIVE_INFINITY
        let right = Number.NEGATIVE_INFINITY
        for (const node of host.querySelectorAll<SVGElement>('[data-id]')) {
          const dataId = node.getAttribute('data-id')
          if (dataId === null) continue
          const element = resolveDiagramElement(props.map, dataId)
          if (element === null || element.elementId !== elementId) continue
          const box = node.getBoundingClientRect()
          left = Math.min(left, box.left)
          top = Math.min(top, box.top)
          right = Math.max(right, box.right)
        }
        if (right >= left) next.set(elementId, { left: right - origin.left, top: top - origin.top })
      }
      setDots((previous) => {
        if (previous.size === next.size) {
          const same = [...next].every(([id, position]) => {
            const old = previous.get(id)
            return old !== undefined
              && Math.abs(old.left - position.left) < 0.5
              && Math.abs(old.top - position.top) < 0.5
          })
          if (same) return previous
        }
        return next
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [props.threadsByElement, props.map, props.markup, props.mode, zoom, pan, props.showThreads, props.wideAside])

  return {
    zoom,
    pan,
    dots,
    adjustZoom,
    resetView,
    exportSvg,
    onCanvasWheel,
    onCanvasPointerDown,
    onCanvasPointerMove,
    onCanvasPointerUp,
  }
}

function useDiagramConvert(props: {
  readonly item: WorkItemView['item']
  readonly actions: WorkItemActions | null
}): {
  readonly converting: boolean
  readonly convertError: string | null
  readonly convert: () => void
} {
  const [converting, setConverting] = useState(false)
  const [convertError, setConvertError] = useState<string | null>(null)

  const convert = (): void => {
    const actions = props.actions
    if (actions === null || converting) return
    setConverting(true)
    setConvertError(null)
    const { revision, title } = props.item
    mermaidToCanvasScene(props.item.text)
      .then((text) => actions.convertToCanvas(revision, text))
      .then(
        ({ workItemId }) => {
          setConverting(false)
          openWorkItem(workItemId, `${title}（画布）`)
        },
        (reason: unknown) => {
          setConverting(false)
          setConvertError(`转为画布失败：${workItemErrorText(reason)}`)
        },
      )
  }

  return { converting, convertError, convert }
}

function renderFallback(
  attempt: RenderState,
  lastGood: RenderedDiagram | null,
  previewSource: string,
  idPrefix: string,
): RenderedDiagram | null {
  if (attempt.ok || lastGood !== null) return null
  return renderValidPrefix(previewSource, idPrefix)
}

function shownState(
  attempt: RenderState,
  lastGood: RenderedDiagram | null,
  fallbackPrefix: RenderedDiagram | null,
): { readonly shown: RenderedDiagram | null; readonly stale: boolean; readonly markup: string } {
  const shown = attempt.ok ? attempt : (lastGood ?? fallbackPrefix)
  return { shown, stale: !attempt.ok && shown !== null, markup: shown?.svg ?? '' }
}

function replaceEditorText(editor: EditorView | null, text: string): void {
  if (editor === null) return
  editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } })
}

function selectedElement(
  map: ReturnType<typeof diagramSourceMap>,
  selectedId: string | null,
): DiagramElement | null {
  if (selectedId === null) return null
  return map.elements.find((element) => element.elementId === selectedId) ?? null
}

function convertDisabled(hasActions: boolean, converting: boolean, dirty: boolean, ok: boolean): boolean {
  return !hasActions || converting || dirty || !ok
}

function convertTitle(dirty: boolean, ok: boolean): string {
  if (dirty) return '有未保存改动，请先保存或放弃后再转为画布'
  return ok ? '用当前源码生成一份可自由编辑的 Excalidraw 画布' : '源码有错误，修好后再转换'
}

function DiagramHeader(props: DiagramHeaderModel): ReactElement {
  return (
    <header className="cwl-diagram-head">
      <button
        type="button"
        className="cwl-diagram-back"
        aria-label="返回工作项列表"
        onClick={() => {
          const tab = document.querySelector<HTMLElement>('[data-testid="sidebar-tab-cowork"]')
          tab?.click()
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>
      <h1 className="cwl-diagram-title">{props.title}</h1>
      <span className="cwl-diagram-path" data-testid="work-item-path">{props.path}</span>
      <span className="cwl-diagram-type">{props.typeLabel}</span>
      <div className="cwl-diagram-head-tools">
        <div className="cwl-diagram-seg" role="tablist" aria-label="视图">
          {DIAGRAM_VIEW_MODES.map((entry) => (
            <Button
              key={entry.id}
              role="tab"
              variant="ghost"
              className="cwl-diagram-seg-btn"
              testId={`diagram-mode-${entry.id}`}
              ariaSelected={props.mode === entry.id}
              onClick={() => props.onChooseMode(entry.id)}
            >
              {entry.label}
            </Button>
          ))}
        </div>
        <Button
          variant="secondary"
          className="cwl-diagram-anno-toggle"
          testId="work-item-thread-count"
          ariaPressed={props.showThreads}
          onClick={() => props.onToggleThreads?.()}
        >
          批注 {props.asideCount}
        </Button>
      </div>
    </header>
  )
}

function DiagramConvertError(props: { readonly message: string | null }): ReactElement | null {
  return props.message === null ? null : (
    <p className="cwl-diagram-error-text cwl-diagram-convert-error" role="alert" data-testid="diagram-convert-error">
      {props.message}
    </p>
  )
}

function DiagramSourceBar(props: DiagramSourceBarModel): ReactElement {
  return (
    <div className="cwl-diagram-src-bar" data-testid="diagram-source-bar">
      <span
        className="cwl-diagram-src-status"
        data-testid="diagram-source-status"
        data-state={props.saving ? 'saving' : props.dirty ? 'dirty' : 'saved'}
      >
        {props.saving ? '保存中…' : props.dirty ? '未保存' : `已保存 · r${props.savedRevision ?? ''}`}
      </span>
      {props.dirty || props.saving ? (
        <>
          <Button
            variant="primary"
            className="cwl-btn cwl-diagram-src-save"
            testId="diagram-source-save"
            disabled={props.saving}
            onClick={props.onSave}
          >
            保存
          </Button>
          <Button
            variant="secondary"
            className="cwl-btn cwl-diagram-src-discard"
            testId="diagram-source-discard"
            disabled={props.saving}
            onClick={props.onDiscard}
          >
            放弃
          </Button>
        </>
      ) : null}
      {props.dirty && props.openSuggestions > 0 ? (
        <span className="cwl-diagram-src-warn" data-testid="diagram-source-suggestion-warn">
          有 {props.openSuggestions} 处待处理建议，保存后可能失效
        </span>
      ) : null}
    </div>
  )
}

function DiagramSourcePane(props: DiagramSourcePaneModel): ReactElement {
  return (
    <section className="cwl-diagram-src-pane" data-testid="diagram-source-pane" hidden={props.mode === 'preview'}>
      <div className="cwl-diagram-src-head">
        <span data-testid="diagram-source-title">源码 · Mermaid</span>
        <span className="cwl-diagram-src-rev">
          已保存 · <span data-testid="work-item-revision">r{props.revision}</span>
        </span>
      </div>
      <div className="cwl-diagram-source" ref={props.sourceHostRef} data-testid="diagram-source" />
      {props.hasActions && (props.dirty || props.saving || props.savedRevision !== null) ? (
        <DiagramSourceBar
          dirty={props.dirty}
          saving={props.saving}
          savedRevision={props.savedRevision}
          openSuggestions={props.openSuggestions}
          onSave={props.onSave}
          onDiscard={props.onDiscard}
        />
      ) : null}
      {props.saveError === null ? null : (
        <p className="cwl-diagram-src-error" role="alert" data-testid="diagram-source-error">
          {props.saveError}
        </p>
      )}
      {props.mode !== 'preview' ? props.errorBanner : null}
    </section>
  )
}

function DiagramPreviewToolbar(props: DiagramPreviewToolbarModel): ReactElement {
  return (
    <div className="cwl-diagram-preview-tools">
      <button
        type="button"
        className="cwl-diagram-ib"
        aria-label="缩小"
        onClick={props.onZoomOut}
      >
        −
      </button>
      <span className="cwl-diagram-zoom">{Math.round(props.zoom * 100)}%</span>
      <button
        type="button"
        className="cwl-diagram-ib"
        aria-label="放大"
        onClick={props.onZoomIn}
      >
        +
      </button>
      <button
        type="button"
        className="cwl-diagram-ib cwl-diagram-ib-text"
        aria-label="适应窗口"
        onClick={props.onResetView}
      >
        适应
      </button>
      <span className="cwl-diagram-tool-sep" aria-hidden="true" />
      <button
        type="button"
        className="cwl-diagram-ib cwl-diagram-ib-text"
        disabled={props.exportDisabled}
        onClick={props.onExport}
      >
        导出 SVG / PNG
      </button>
      <Button
        variant="ghost"
        className="cwl-diagram-ib cwl-diagram-ib-convert"
        testId="diagram-convert"
        disabled={props.convertDisabled}
        title={props.convertTitle}
        onClick={props.onConvert}
      >
        {props.converting ? '正在转换…' : '转为画布'}
      </Button>
    </div>
  )
}

function DiagramElementDetail(props: {
  readonly selected: DiagramElement
  readonly annotateDisabled: boolean
  readonly onAnnotate: (element: DiagramElement) => void
}): ReactElement {
  return (
    <div className="cwl-diagram-detail" data-testid="diagram-detail" data-element={props.selected.elementId}>
      <Chip className="cwl-chip" tone="accent">{KIND_LABEL[props.selected.kind]}</Chip>
      <span className="cwl-diagram-detail-id">{props.selected.elementId}</span>
      <span className="cwl-diagram-detail-label">{props.selected.label === '' ? '（无文字）' : props.selected.label}</span>
      <span className="cwl-diagram-detail-lines">第 {props.selected.lines.join('、')} 行</span>
      <Button
        variant="primary"
        className="cwl-btn"
        testId="diagram-annotate"
        disabled={props.annotateDisabled}
        onClick={() => props.onAnnotate(props.selected)}
      >
        批注
      </Button>
    </div>
  )
}

function DiagramCanvas(props: DiagramCanvasModel): ReactElement {
  return (
    <>
      <div className="cwl-diagram-canvas">
        <div
          className="cwl-diagram-svg"
          ref={props.svgHostRef}
          data-testid="diagram-svg"
          style={props.zoom === 1 && props.pan.x === 0 && props.pan.y === 0
            ? undefined
            : { transform: `translate(${props.pan.x}px, ${props.pan.y}px) scale(${props.zoom})` }}
          onClick={props.onSvgClick}
        />
        {[...props.threadsByElement.entries()].map(([elementId, threads]) => {
          const position = props.dots.get(elementId)
          if (position === undefined) return null
          const unresolved = threads.some((thread) => !thread.resolved)
          return (
            <span
              key={elementId}
              className="cwl-diagram-dot-slot"
              style={{ left: position.left, top: position.top }}
            >
              <Button
                variant="ghost"
                className="cwl-diagram-dot"
                testId={`diagram-dot-${elementId}`}
                ariaLabel={`元素 ${elementId} 的 ${threads.length} 条批注`}
                ariaPressed={props.openElementId === elementId}
                data={{ 'data-element': elementId, 'data-resolved': unresolved ? undefined : 'true' }}
                onClick={() => props.onToggleElement(elementId)}
              >
                {threads.length}
              </Button>
            </span>
          )
        })}
      </div>

      {props.empty ? (
        <EmptyState className="cwl-empty" testId="diagram-empty" role="status">
          源码有错误，还没有成功渲染过。
        </EmptyState>
      ) : null}

      <div className="cwl-diagram-minimap" aria-hidden="true">
        <div
          className="cwl-diagram-minimap-vp"
          style={props.zoom === 1 ? undefined : { transform: `scale(${Math.min(1.6, Math.max(0.4, 1 / props.zoom))})` }}
        />
      </div>
      <div className="cwl-diagram-hint">点节点跳到源码对应行 · 拖动平移 · 滚轮缩放</div>
    </>
  )
}

function DiagramPreviewPane(props: DiagramPreviewPaneModel): ReactElement {
  const selected = props.selected
  return (
    <section className="cwl-diagram-preview-pane" data-testid="diagram-preview-pane" hidden={props.mode === 'source'}>
      <div className="cwl-diagram-preview-head">
        <span className="cwl-diagram-meta">预览</span>
        <DiagramPreviewToolbar {...props.toolbar} />
      </div>

      <div
        className="cwl-diagram-preview"
        data-testid="diagram-preview"
        data-stale={props.stale ? 'true' : undefined}
        onWheel={props.onWheel}
        onPointerDown={props.onPointerDown}
        onPointerMove={props.onPointerMove}
        onPointerUp={props.onPointerUp}
      >
        {selected === null ? null : (
          <DiagramElementDetail
            selected={selected}
            annotateDisabled={props.annotateDisabled}
            onAnnotate={props.onAnnotate}
          />
        )}

        <DiagramCanvas {...props.canvas} />

        {props.mode === 'preview' ? props.errorBanner : null}
      </div>
    </section>
  )
}

function DiagramAside(props: DiagramAsideModel): ReactElement {
  const draftElement = props.draftElement
  return (
    <aside className="cwl-diagram-aside" aria-label="批注">
      <div className="cwl-diagram-aside-head">
        <span className="cwl-diagram-meta">批注 · 锚定到节点</span>
        {props.openElementId === null ? null : (
          <Button
            variant="ghost"
            className="cwl-diagram-threads-close"
            testId="diagram-threads-close"
            onClick={props.onCloseThreads}
          >
            关闭
          </Button>
        )}
      </div>

      {draftElement === null ? null : (
        <DiagramAnnotationCompose
          draftElement={draftElement}
          draftBody={props.draftBody}
          att={props.att}
          busy={props.busy}
          actionError={props.actionError}
          onBodyChange={props.onBodyChange}
          onSubmit={props.onSubmit}
          onCancel={props.onCancel}
        />
      )}

      <DiagramThreadsList {...props.threadsList} />

      <DiagramSuggestionsList {...props.suggestionsList} />
    </aside>
  )
}

function DiagramAnnotationCompose(props: {
  readonly draftElement: DiagramElement
  readonly draftBody: string
  readonly att: ReturnType<typeof useAttachments>
  readonly busy: boolean
  readonly actionError: string | null
  readonly onBodyChange: (value: string) => void
  readonly onSubmit: () => void
  readonly onCancel: () => void
}): ReactElement {
  return (
    <div className="cwl-diagram-card cwl-diagram-compose" data-testid="diagram-compose">
      <p className="cwl-diagram-compose-title">
        在元素 {props.draftElement.elementId}「{props.draftElement.label}」上写批注
      </p>
      <div className="cwl-att-compose" onPaste={props.att.onPaste}>
        <CommentInput
          label="批注内容"
          className="cwl-input"
          testId="diagram-annotation-input"
          placeholder="写下批注…"
          value={props.draftBody}
          disabled={props.busy}
          onValue={props.onBodyChange}
          onSubmit={props.onSubmit}
        />
        <AttachmentTray pending={props.att} disabled={props.busy} testId="diagram-annotation" />
      </div>
      <div className="cwl-diagram-compose-actions">
        <Button
          variant="primary"
          className="cwl-btn"
          testId="diagram-annotation-save"
          disabled={props.busy || props.att.reading || (props.draftBody.trim() === '' && props.att.list.length === 0)}
          onClick={props.onSubmit}
        >
          提交批注
        </Button>
        <Button
          variant="ghost"
          className="cwl-btn"
          testId="diagram-annotation-cancel"
          disabled={props.busy}
          onClick={props.onCancel}
        >
          取消
        </Button>
      </div>
      {props.actionError === null ? null : <p className="cwl-diagram-error-text" role="alert">{props.actionError}</p>}
    </div>
  )
}

function DiagramThreadsList(props: DiagramThreadsListModel): ReactElement {
  return (
    <div className="cwl-diagram-threads-list" data-testid="diagram-threads">
      {props.threads.map((thread) => (
        <DiagramThread
          key={thread.threadId}
          thread={thread}
          highlighted={thread.threadId === props.activeThreadId}
          actions={props.actions}
          utcOffsetMinutes={props.utcOffsetMinutes}
        />
      ))}
    </div>
  )
}

function DiagramSuggestionsList(props: DiagramSuggestionsListModel): ReactElement {
  return (
    <>
      {props.suggestions.map((suggestion) => (
        <DiagramSuggestionCard
          key={suggestion.suggestionId}
          suggestion={suggestion}
          conflict={props.conflicts.includes(suggestion.suggestionId)}
          stale={props.stale.includes(suggestion.suggestionId)}
          topicTitle={props.topicTitle}
          actions={props.actions}
        />
      ))}
    </>
  )
}

function DiagramErrorBanner(props: {
  readonly attempt: RenderState
  readonly stale: boolean
  readonly onJump: () => void
}): ReactElement | null {
  const attempt = props.attempt
  if (attempt.ok) return null
  const text = failureText(attempt)
  return (
    <Button
      variant="ghost"
      className="cwl-diagram-error"
      testId="diagram-error"
      ariaLabel={`图表错误：${text}`}
      onClick={props.onJump}
    >
      <span className="cwl-diagram-error-text-body">
        {text}。{props.stale ? '右侧保持显示上一次成功的结果。' : '修改源码后重新渲染。'}
      </span>
      <span className="cwl-diagram-error-jump">定位</span>
    </Button>
  )
}

function replyBoxState(
  reply: string,
  reading: boolean,
  attachmentCount: number,
  focused: boolean,
): { readonly canReply: boolean; readonly showActions: boolean } {
  const hasBody = reply.trim() !== '' || attachmentCount > 0
  return { canReply: !reading && hasBody, showActions: focused || hasBody }
}

function DiagramThread(props: {
  readonly thread: AnnotationThread
  readonly highlighted: boolean
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}): ReactElement {
  const [reply, setReply] = useState('')
  const att = useAttachments()
  const [focused, setFocused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const replyState = replyBoxState(reply, att.reading, att.list.length, focused)

  const run = (task: () => Promise<unknown>): void => {
    setBusy(true)
    setError(null)
    task().then(
      () => setBusy(false),
      (reason: unknown) => {
        setBusy(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  const sendReply = (): void => {
    const actions = props.actions
    if (!replyState.canReply || actions === null) return
    run(async () => {
      await actions.reply(props.thread.threadId, reply.trim(), att.list)
      setReply('')
      att.clear()
    })
  }

  const askTopic = (): void => {
    const actions = props.actions
    if (actions === null) return
    run(() => actions.askTopic(props.thread.threadId))
  }

  const resolveThread = (): void => {
    const actions = props.actions
    if (actions === null) return
    run(() => actions.resolveThread(props.thread.threadId, true))
  }

  return (
    <article
      className="cwl-diagram-card"
      data-highlighted={props.highlighted ? 'true' : undefined}
      data-testid={`diagram-thread-${props.thread.threadId}`}
    >
      <DiagramThreadFirstComment thread={props.thread} />
      {props.thread.comments.slice(1).map((comment) => (
        <div className="cwl-diagram-card-reply" key={comment.commentId}>
          <DiagramCommentHead
            author={comment.author}
            label={AUTHOR_LABEL[comment.author]}
            meta={<span className="cwl-diagram-meta">{formatClock(comment.createdAt, props.utcOffsetMinutes)}</span>}
          />
          <p className="cwl-diagram-card-body">{comment.body}</p>
          <AttachmentList items={comment.attachments} />
        </div>
      ))}
      <DiagramThreadTags thread={props.thread} utcOffsetMinutes={props.utcOffsetMinutes} />
      {props.actions === null || props.thread.resolved ? null : (
        <DiagramReplyBox
          threadId={props.thread.threadId}
          anchorStatus={props.thread.anchorStatus}
          reply={reply}
          att={att}
          busy={busy}
          canReply={replyState.canReply}
          showActions={replyState.showActions}
          onReplyChange={setReply}
          onReply={sendReply}
          onAsk={askTopic}
          onResolve={resolveThread}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      )}
      {error === null ? null : <p className="cwl-diagram-error-text" role="alert">{error}</p>}
    </article>
  )
}

function DiagramThreadFirstComment(props: { readonly thread: AnnotationThread }): ReactElement | null {
  const first = props.thread.comments[0]
  if (first === undefined) return null
  const element = props.thread.element
  const meta = element === null ? null : (
    <span className="cwl-diagram-meta">{element.label || `元素 ${element.elementId}`}</span>
  )
  return (
    <>
      <DiagramCommentHead
        author={first.author}
        label={AUTHOR_LABEL[first.author]}
        meta={meta}
      />
      <p className="cwl-diagram-card-body">{first.body}</p>
      <AttachmentList items={first.attachments} />
    </>
  )
}

function DiagramCommentHead(props: {
  readonly author: WorkItemAuthor
  readonly label: string
  readonly meta: ReactElement | null
}): ReactElement {
  return (
    <div className="cwl-diagram-card-head">
      <span className="cwl-diagram-av" data-author={props.author}>{AUTHOR_BADGE[props.author]}</span>
      <span className="cwl-diagram-card-author">{props.label}</span>
      {props.meta}
    </div>
  )
}

function DiagramThreadTags(props: {
  readonly thread: AnnotationThread
  readonly utcOffsetMinutes: number
}): ReactElement {
  return (
    <div className="cwl-diagram-thread-tags">
      {props.thread.resolved ? <Chip className="cwl-chip" tone="ok">已解决</Chip> : null}
      {props.thread.anchorStatus === 'stale' ? <Chip className="cwl-chip" tone="warn">元素已改动</Chip> : null}
      {props.thread.askedAt === null ? null : (
        <Chip className="cwl-chip" tone="model">已请主题修改 · {formatClock(props.thread.askedAt, props.utcOffsetMinutes)}</Chip>
      )}
    </div>
  )
}

function DiagramReplyBox(props: {
  readonly threadId: string
  readonly anchorStatus: AnnotationThread['anchorStatus']
  readonly reply: string
  readonly att: ReturnType<typeof useAttachments>
  readonly busy: boolean
  readonly canReply: boolean
  readonly showActions: boolean
  readonly onReplyChange: (value: string) => void
  readonly onReply: () => void
  readonly onAsk: () => void
  readonly onResolve: () => void
  readonly onFocus: () => void
  readonly onBlur: () => void
}): ReactElement {
  return (
    <div
      className="cwl-diagram-reply-box"
      onFocus={props.onFocus}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) props.onBlur()
      }}
    >
      <div className="cwl-att-compose" onPaste={props.att.onPaste}>
        <CommentInput
          label="回复批注"
          className="cwl-diagram-reply-input"
          testId={`diagram-reply-${props.threadId}`}
          placeholder="让主题修改，或回复…"
          value={props.reply}
          disabled={props.busy}
          onValue={props.onReplyChange}
          onSubmit={props.onReply}
        />
        <AttachmentTray pending={props.att} disabled={props.busy} testId={`diagram-reply-${props.threadId}`} />
      </div>
      {props.showActions ? (
        <DiagramThreadActions
          threadId={props.threadId}
          anchorStatus={props.anchorStatus}
          busy={props.busy}
          canReply={props.canReply}
          onReply={props.onReply}
          onAsk={props.onAsk}
          onResolve={props.onResolve}
        />
      ) : null}
    </div>
  )
}

function DiagramThreadActions(props: {
  readonly threadId: string
  readonly anchorStatus: AnnotationThread['anchorStatus']
  readonly busy: boolean
  readonly canReply: boolean
  readonly onReply: () => void
  readonly onAsk: () => void
  readonly onResolve: () => void
}): ReactElement {
  return (
    <div className="cwl-diagram-card-actions">
      <Button
        variant="primary"
        className="cwl-diagram-card-btn cwl-diagram-card-btn-primary"
        testId={`diagram-reply-send-${props.threadId}`}
        disabled={props.busy || !props.canReply}
        onClick={props.onReply}
      >
        回复
      </Button>
      {props.anchorStatus === 'stale' ? null : (
        <Button
          variant="secondary"
          className="cwl-diagram-card-btn"
          testId={`diagram-ask-${props.threadId}`}
          disabled={props.busy}
          onClick={props.onAsk}
        >
          让主题修改
        </Button>
      )}
      <Button
        variant="ghost"
        className="cwl-diagram-card-btn"
        testId={`diagram-resolve-${props.threadId}`}
        disabled={props.busy}
        onClick={props.onResolve}
      >
        解决
      </Button>
    </div>
  )
}

function suggestionActionState(
  hasActions: boolean,
  busy: boolean,
  conflict: boolean,
  stale: boolean,
): { readonly rejectDisabled: boolean; readonly acceptDisabled: boolean } {
  return {
    rejectDisabled: !hasActions || busy,
    acceptDisabled: !hasActions || busy || conflict || stale,
  }
}

function DiagramSuggestionCard(props: {
  readonly suggestion: Suggestion
  readonly conflict: boolean
  readonly stale: boolean
  readonly topicTitle: string | null
  readonly actions: WorkItemActions | null
}): ReactElement {
  const [busy, setBusy] = useState(false)
  const [showDiff, setShowDiff] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const decide = (accept: boolean): void => {
    const actions = props.actions
    if (actions === null || busy) return
    setBusy(true)
    setError(null)
    actions.resolveSuggestion(props.suggestion.suggestionId, accept).then(
      () => setBusy(false),
      (reason: unknown) => {
        setBusy(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  const label = props.suggestion.author === 'topic' && props.topicTitle !== null
    ? `${props.topicTitle} · 建议`
    : `${AUTHOR_LABEL[props.suggestion.author]} · 建议`
  const actionState = suggestionActionState(props.actions !== null, busy, props.conflict, props.stale)

  return (
    <article className="cwl-diagram-card" data-testid={`diagram-suggestion-${props.suggestion.suggestionId}`}>
      <DiagramSuggestionHead suggestion={props.suggestion} label={label} />
      <p
        className="cwl-diagram-card-body"
        onClick={() => setShowDiff((value) => !value)}
        title="点击展开或收起源码改动对照"
      >
        {props.suggestion.rationale === '' ? `建议修改：${props.suggestion.anchor.quote}` : props.suggestion.rationale}
      </p>
      {showDiff ? <DiagramSuggestionDiff suggestion={props.suggestion} /> : null}
      <DiagramSuggestionTags
        suggestion={props.suggestion}
        conflict={props.conflict}
        stale={props.stale}
      />
      <DiagramSuggestionActions
        suggestionId={props.suggestion.suggestionId}
        rejectDisabled={actionState.rejectDisabled}
        acceptDisabled={actionState.acceptDisabled}
        onReject={() => decide(false)}
        onAccept={() => decide(true)}
      />
      {error === null ? null : <p className="cwl-diagram-error-text" role="alert">{error}</p>}
    </article>
  )
}

function DiagramSuggestionHead(props: {
  readonly suggestion: Suggestion
  readonly label: string
}): ReactElement {
  return (
    <div className="cwl-diagram-card-head">
      <span className="cwl-diagram-av" data-author={props.suggestion.author}>{AUTHOR_BADGE[props.suggestion.author]}</span>
      <span className="cwl-diagram-card-author">{props.label}</span>
    </div>
  )
}

function DiagramSuggestionDiff(props: { readonly suggestion: Suggestion }): ReactElement {
  return (
    <div className="cwl-diagram-sugg-diff" data-testid={`suggestion-diff-${props.suggestion.suggestionId}`}>
      <del className="cwl-anno-del">{props.suggestion.anchor.quote}</del>
      {props.suggestion.replacement === '' ? null : <ins className="cwl-anno-ins">{props.suggestion.replacement}</ins>}
    </div>
  )
}

function DiagramSuggestionTags(props: {
  readonly suggestion: Suggestion
  readonly conflict: boolean
  readonly stale: boolean
}): ReactElement | null {
  if (!props.conflict && !props.stale) return null
  return (
    <div className="cwl-diagram-thread-tags">
      {props.conflict ? (
        <Chip className="cwl-chip" tone="warn" testId={`suggestion-conflict-${props.suggestion.suggestionId}`}>
          与前一条重叠，先处理前一条
        </Chip>
      ) : null}
      {props.stale ? <Chip className="cwl-chip" tone="warn">原文已找不到</Chip> : null}
    </div>
  )
}

function DiagramSuggestionActions(props: {
  readonly suggestionId: string
  readonly rejectDisabled: boolean
  readonly acceptDisabled: boolean
  readonly onReject: () => void
  readonly onAccept: () => void
}): ReactElement {
  return (
    <div className="cwl-diagram-card-actions">
      <Button
        variant="secondary"
        className="cwl-diagram-card-btn"
        testId={`suggestion-reject-${props.suggestionId}`}
        disabled={props.rejectDisabled}
        onClick={props.onReject}
      >
        拒绝
      </Button>
      <Button
        variant="primary"
        className="cwl-diagram-card-btn cwl-diagram-card-btn-primary"
        testId={`suggestion-accept-${props.suggestionId}`}
        disabled={props.acceptDisabled}
        onClick={props.onAccept}
      >
        接受
      </Button>
    </div>
  )
}
