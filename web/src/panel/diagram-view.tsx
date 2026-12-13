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
  type KeyboardEvent,
  type MouseEvent,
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
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { Input } from '../shared/ui/field.tsx'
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
  const { item } = view
  const rawId = useId()
  const idPrefix = useMemo(() => idPrefixOf(rawId), [rawId])
  // 草稿与已保存文本分开：编辑器里改的是 draft，item.text 只在保存 / 外部更新后变。
  const [draft, setDraft] = useState(item.text)
  const [savedText, setSavedText] = useState(item.text)
  const [previewSource, setPreviewSource] = useState(item.text)
  const map = useMemo(() => diagramSourceMap(draft), [draft])
  const attempt = useMemo(() => renderDiagram(previewSource, idPrefix), [previewSource, idPrefix])
  const dirty = draft !== savedText

  const [mode, setMode] = useState<DiagramViewMode>('preview')
  const [wideAside, setWideAside] = useState(true)
  const sectionRef = useRef<HTMLElement | null>(null)
  const modeChosenRef = useRef(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [highlightIds, setHighlightIds] = useState<readonly string[]>([])
  const [sourceLines, setSourceLines] = useState<readonly number[]>([])
  const [scrollLine, setScrollLine] = useState<number | null>(null)
  const [openElementId, setOpenElementId] = useState<string | null>(null)
  const [draftElement, setDraftElement] = useState<DiagramElement | null>(null)
  const [draftBody, setDraftBody] = useState('')
  const draftAtt = useAttachments()
  const [busy, setBusy] = useState(false)
  const [converting, setConverting] = useState(false)
  const [convertError, setConvertError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [lastGood, setLastGood] = useState<{ readonly svg: string; readonly type: string } | null>(null)
  const [savedRevision, setSavedRevision] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<{ readonly x: number; readonly y: number }>({ x: 0, y: 0 })
  const dragRef = useRef<{
    readonly pointerId: number
    readonly startX: number
    readonly startY: number
    readonly origX: number
    readonly origY: number
  } | null>(null)

  const svgHostRef = useRef<HTMLDivElement | null>(null)
  const sourceHostRef = useRef<HTMLDivElement | null>(null)
  const editorRef = useRef<EditorView | null>(null)
  const sourceLinesRef = useRef<readonly number[]>(sourceLines)
  const scrollLineRef = useRef<number | null>(scrollLine)
  const baseRevisionRef = useRef(item.revision)
  const savedTextRef = useRef(item.text)
  const draftRef = useRef(draft)
  sourceLinesRef.current = sourceLines
  scrollLineRef.current = scrollLine
  draftRef.current = draft

  const openSuggestionList = useMemo(
    () => view.suggestions.filter((suggestion) => suggestion.status === 'open'),
    [view.suggestions],
  )
  const suggestionLayout = useMemo(
    () => suggestionSegments(item.text, item.revision, view.suggestions),
    [item.text, item.revision, view.suggestions],
  )
  const openSuggestions = openSuggestionList.length
  const openThreadCount = useMemo(
    () => view.threads.filter((thread) => !thread.resolved).length,
    [view.threads],
  )
  const asideCount = openThreadCount + openSuggestions
  const suggestLines = useMemo(
    () => suggestionLineNumbers(draft, openSuggestionList),
    [draft, openSuggestionList],
  )
  const suggestLinesRef = useRef<readonly number[]>(suggestLines)
  suggestLinesRef.current = suggestLines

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

  useEffect(() => {
    if (attempt.ok) setLastGood({ svg: attempt.svg, type: attempt.type })
  }, [attempt])

  const fallbackPrefix = useMemo(
    () => (attempt.ok || lastGood !== null ? null : renderValidPrefix(previewSource, idPrefix)),
    [attempt.ok, lastGood, previewSource, idPrefix],
  )
  const shown = attempt.ok ? attempt : (lastGood ?? fallbackPrefix)
  const stale = !attempt.ok && shown !== null
  const markup = shown?.svg ?? ''

  // SVG 只在内容变化时重写；高亮另走一次 DOM 标记，避免每次选中都重建 SVG。
  useLayoutEffect(() => {
    const host = svgHostRef.current
    if (host === null) return
    host.innerHTML = markup
  }, [markup])

  useLayoutEffect(() => {
    const host = svgHostRef.current
    if (host === null) return
    const wanted = new Set(highlightIds)
    const suggestLineSet = new Set(suggestLines)
    for (const node of host.querySelectorAll<SVGElement>('[data-id]')) {
      const dataId = node.getAttribute('data-id')
      if (dataId === null) continue
      const element = resolveDiagramElement(map, dataId)
      if (element !== null && wanted.has(element.elementId)) node.setAttribute('data-highlighted', 'true')
      else node.removeAttribute('data-highlighted')
      if (element !== null && suggestLineSet.has(element.defineLine)) node.setAttribute('data-suggested', 'true')
      else node.removeAttribute('data-suggested')
    }
  }, [markup, map, highlightIds, suggestLines])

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
    const element = resolveDiagramElement(map, dataId)
    if (element !== null) selectElement(element)
  }

  // 源码光标所在行 → 高亮 elementsAtLine 的元素；按编辑器里的当前文本算，不等防抖。
  const onEditorText = (text: string, line: number): void => {
    const ids = elementsAtLine(diagramSourceMap(text), line)
    setHighlightIds(ids)
    setSelectedId(ids.length === 1 ? ids[0] ?? null : null)
    setSourceLines([])
    setScrollLine(null)
  }
  const onEditorTextRef = useRef(onEditorText)
  onEditorTextRef.current = onEditorText

  /** 把编辑器正文整体换成 text（外部更新 / 放弃时用）；会触发一次 docChanged。 */
  const replaceEditorText = (text: string): void => {
    const editor = editorRef.current
    if (editor === null) return
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } })
  }

  // CodeMirror 建一次：源码可编辑（接上命令时），语法高亮走 mermaid-language。
  useEffect(() => {
    const parent = sourceHostRef.current
    if (parent === null) return
    const editable = actions !== null
    const state = EditorState.create({
      doc: item.text,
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
          if (update.docChanged) setDraft(text)
          const line = update.state.doc.lineAt(update.state.selection.main.head).number
          onEditorTextRef.current(text, line)
        }),
      ],
    })
    const editor = new EditorView({ state, parent })
    editorRef.current = editor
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
      editorRef.current = null
    }
  }, [])

  // 外部更新（接受建议 / 别的会话改版）：没有未保存改动时同步编辑器，有草稿时保留草稿，
  // 让保存走 stale_revision 报错，不自动覆盖。
  useEffect(() => {
    if (item.text === savedTextRef.current) return
    if (draftRef.current !== savedTextRef.current) return
    savedTextRef.current = item.text
    setSavedText(item.text)
    setDraft(item.text)
    setPreviewSource(item.text)
    setSavedRevision(null)
    setSaveError(null)
    baseRevisionRef.current = item.revision
    replaceEditorText(item.text)
  }, [item.text, item.revision])

  // 编辑时预览防抖：输入停顿后再用新文本重渲染。
  useEffect(() => {
    if (draft === previewSource) return undefined
    const timer = window.setTimeout(() => setPreviewSource(draft), PREVIEW_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, previewSource])

  // 选中元素 / 错误行变化时，更新源码装饰并滚到目标行。
  useEffect(() => {
    const editor = editorRef.current
    if (editor === null) return
    editor.dispatch({ effects: setSourceHighlight.of(sourceLines) })
    if (scrollLine === null) return
    const lineNumber = Math.min(Math.max(scrollLine, 1), editor.state.doc.lines)
    editor.dispatch({ effects: EditorView.scrollIntoView(editor.state.doc.line(lineNumber).from, { y: 'start' }) })
  }, [sourceLines, scrollLine])

  // 待处理建议行高亮随建议或源码文本更新。
  useEffect(() => {
    const editor = editorRef.current
    if (editor === null) return
    editor.dispatch({ effects: setSuggestionHighlight.of(suggestLines) })
  }, [suggestLines])

  // 从预览切到分栏 / 源码时，CodeMirror 需要重新量一次宽度。
  useEffect(() => {
    if (mode !== 'split' && mode !== 'source') return
    editorRef.current?.requestMeasure()
  }, [mode])

  // 元素批注：按 elementId 分组，SVG 上每个有批注的元素画一个点。
  const threadsByElement = useMemo(() => {
    const grouped = new Map<string, AnnotationThread[]>()
    for (const thread of view.threads) {
      const elementId = thread.element?.elementId
      if (elementId === undefined) continue
      const list = grouped.get(elementId)
      if (list === undefined) grouped.set(elementId, [thread])
      else list.push(thread)
    }
    return grouped
  }, [view.threads])

  const [dots, setDots] = useState<ReadonlyMap<string, { readonly left: number; readonly top: number }>>(new Map())
  useLayoutEffect(() => {
    const host = svgHostRef.current
    if (host === null) return undefined
    const measure = (): void => {
      const origin = host.getBoundingClientRect()
      const next = new Map<string, { left: number; top: number }>()
      for (const elementId of threadsByElement.keys()) {
        let left = Number.POSITIVE_INFINITY
        let top = Number.POSITIVE_INFINITY
        let right = Number.NEGATIVE_INFINITY
        for (const node of host.querySelectorAll<SVGElement>('[data-id]')) {
          const dataId = node.getAttribute('data-id')
          if (dataId === null) continue
          const element = resolveDiagramElement(map, dataId)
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
  }, [threadsByElement, map, markup, mode, zoom, pan, showThreads, wideAside])

  const selected = selectedId === null
    ? null
    : map.elements.find((element) => element.elementId === selectedId) ?? null

  const activeThreadId = useMemo(() => {
    if (openElementId !== null) {
      const list = threadsByElement.get(openElementId)
      return list?.[0]?.threadId ?? null
    }
    return view.threads.find((thread) => !thread.resolved)?.threadId ?? null
  }, [openElementId, threadsByElement, view.threads])

  const submitAnnotation = (): void => {
    if (draftElement === null || actions === null) return
    const body = draftBody.trim()
    if (draftAtt.reading || (body === '' && draftAtt.list.length === 0)) return
    setBusy(true)
    setActionError(null)
    actions.addElementAnnotation(
      { elementId: draftElement.elementId, label: draftElement.label, revision: item.revision },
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

  const save = (): void => {
    if (actions === null || saving || !dirty) return
    setSaving(true)
    setSaveError(null)
    actions.revise(baseRevisionRef.current, draft).then(
      (result) => {
        setSaving(false)
        savedTextRef.current = draft
        setSavedText(draft)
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
    savedTextRef.current = item.text
    setSavedText(item.text)
    setDraft(item.text)
    setPreviewSource(item.text)
    setSavedRevision(null)
    setSaveError(null)
    baseRevisionRef.current = item.revision
    replaceEditorText(item.text)
  }

  const convert = (): void => {
    if (actions === null || converting) return
    setConverting(true)
    setConvertError(null)
    const { revision, title } = view.item
    mermaidToCanvasScene(view.item.text)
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

  const exportSvg = (): void => {
    if (markup === '') return
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${item.title || 'diagram'}.svg`
    link.click()
    URL.revokeObjectURL(url)
  }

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

  const jumpToError = (): void => {
    if (attempt.ok) return
    chooseMode('source')
    setHighlightIds(
      attempt.line > 0 ? elementsAtLine(diagramSourceMap(previewSource), attempt.line) : [],
    )
    setSourceLines(attempt.line > 0 ? [attempt.line] : [])
    setScrollLine(attempt.line > 0 ? attempt.line : null)
  }

  const errorBanner = attempt.ok ? null : (
    <Button
      variant="ghost"
      className="cwl-diagram-error"
      testId="diagram-error"
      ariaLabel={`图表错误：${failureText(attempt)}`}
      onClick={jumpToError}
    >
      <span className="cwl-diagram-error-text-body">
        {failureText(attempt)}。{stale ? '右侧保持显示上一次成功的结果。' : '修改源码后重新渲染。'}
      </span>
      <span className="cwl-diagram-error-jump">定位</span>
    </Button>
  )

  return (
    <section
      className="cwl-diagram"
      data-testid="diagram-view"
      data-mode={mode}
      data-aside={wideAside ? 'side' : 'stack'}
      ref={sectionRef}
      aria-label="图表查看器"
    >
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
        <h1 className="cwl-diagram-title">{item.title}</h1>
        <span className="cwl-diagram-path" data-testid="work-item-path">{item.path}</span>
        <span className="cwl-diagram-type">{diagramTypeLabel(shown?.type)}</span>
        <div className="cwl-diagram-head-tools">
          <div className="cwl-diagram-seg" role="tablist" aria-label="视图">
            {DIAGRAM_VIEW_MODES.map((entry) => (
              <Button
                key={entry.id}
                role="tab"
                variant="ghost"
                className="cwl-diagram-seg-btn"
                testId={`diagram-mode-${entry.id}`}
                ariaSelected={mode === entry.id}
                onClick={() => chooseMode(entry.id)}
              >
                {entry.label}
              </Button>
            ))}
          </div>
          <Button
            variant="secondary"
            className="cwl-diagram-anno-toggle"
            testId="work-item-thread-count"
            ariaPressed={showThreads}
            onClick={() => onToggleThreads?.()}
          >
            批注 {asideCount}
          </Button>
        </div>
      </header>

      {convertError === null ? null : (
        <p className="cwl-diagram-error-text cwl-diagram-convert-error" role="alert" data-testid="diagram-convert-error">
          {convertError}
        </p>
      )}

      <div className="cwl-diagram-workspace" data-mode={mode}>
        <section className="cwl-diagram-src-pane" data-testid="diagram-source-pane" hidden={mode === 'preview'}>
          <div className="cwl-diagram-src-head">
            <span data-testid="diagram-source-title">源码 · Mermaid</span>
            <span className="cwl-diagram-src-rev">
              已保存 · <span data-testid="work-item-revision">r{item.revision}</span>
            </span>
          </div>
          <div className="cwl-diagram-source" ref={sourceHostRef} data-testid="diagram-source" />
          {actions === null || (!dirty && !saving && savedRevision === null) ? null : (
            <div className="cwl-diagram-src-bar" data-testid="diagram-source-bar">
              <span
                className="cwl-diagram-src-status"
                data-testid="diagram-source-status"
                data-state={saving ? 'saving' : dirty ? 'dirty' : 'saved'}
              >
                {saving ? '保存中…' : dirty ? '未保存' : `已保存 · r${savedRevision ?? ''}`}
              </span>
              {dirty || saving ? (
                <>
                  <Button
                    variant="primary"
                    className="cwl-btn cwl-diagram-src-save"
                    testId="diagram-source-save"
                    disabled={saving}
                    onClick={save}
                  >
                    保存
                  </Button>
                  <Button
                    variant="secondary"
                    className="cwl-btn cwl-diagram-src-discard"
                    testId="diagram-source-discard"
                    disabled={saving}
                    onClick={discard}
                  >
                    放弃
                  </Button>
                </>
              ) : null}
              {dirty && openSuggestions > 0 ? (
                <span className="cwl-diagram-src-warn" data-testid="diagram-source-suggestion-warn">
                  有 {openSuggestions} 处待处理建议，保存后可能失效
                </span>
              ) : null}
            </div>
          )}
          {saveError === null ? null : (
            <p className="cwl-diagram-src-error" role="alert" data-testid="diagram-source-error">
              {saveError}
            </p>
          )}
          {mode !== 'preview' ? errorBanner : null}
        </section>

        <section className="cwl-diagram-preview-pane" data-testid="diagram-preview-pane" hidden={mode === 'source'}>
          <div className="cwl-diagram-preview-head">
            <span className="cwl-diagram-meta">预览</span>
            <div className="cwl-diagram-preview-tools">
              <button
                type="button"
                className="cwl-diagram-ib"
                aria-label="缩小"
                onClick={() => adjustZoom(-ZOOM_STEP)}
              >
                −
              </button>
              <span className="cwl-diagram-zoom">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="cwl-diagram-ib"
                aria-label="放大"
                onClick={() => adjustZoom(ZOOM_STEP)}
              >
                +
              </button>
              <button
                type="button"
                className="cwl-diagram-ib cwl-diagram-ib-text"
                aria-label="适应窗口"
                onClick={resetView}
              >
                适应
              </button>
              <span className="cwl-diagram-tool-sep" aria-hidden="true" />
              <button
                type="button"
                className="cwl-diagram-ib cwl-diagram-ib-text"
                disabled={markup === ''}
                onClick={exportSvg}
              >
                导出 SVG / PNG
              </button>
              <Button
                variant="ghost"
                className="cwl-diagram-ib cwl-diagram-ib-convert"
                testId="diagram-convert"
                disabled={actions === null || converting || dirty || !attempt.ok}
                title={
                  dirty
                    ? '有未保存改动，请先保存或放弃后再转为画布'
                    : attempt.ok
                      ? '用当前源码生成一份可自由编辑的 Excalidraw 画布'
                      : '源码有错误，修好后再转换'
                }
                onClick={convert}
              >
                {converting ? '正在转换…' : '转为画布'}
              </Button>
            </div>
          </div>

          <div
            className="cwl-diagram-preview"
            data-testid="diagram-preview"
            data-stale={stale ? 'true' : undefined}
            onWheel={onCanvasWheel}
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerUp}
          >
            {selected === null ? null : (
              <div className="cwl-diagram-detail" data-testid="diagram-detail" data-element={selected.elementId}>
                <Chip className="cwl-chip" tone="accent">{KIND_LABEL[selected.kind]}</Chip>
                <span className="cwl-diagram-detail-id">{selected.elementId}</span>
                <span className="cwl-diagram-detail-label">{selected.label === '' ? '（无文字）' : selected.label}</span>
                <span className="cwl-diagram-detail-lines">第 {selected.lines.join('、')} 行</span>
                <Button
                  variant="primary"
                  className="cwl-btn"
                  testId="diagram-annotate"
                  disabled={actions === null}
                  onClick={() => {
                    setDraftElement(selected)
                    setDraftBody('')
                    setActionError(null)
                    if (!showThreads) onToggleThreads?.()
                  }}
                >
                  批注
                </Button>
              </div>
            )}

            <div className="cwl-diagram-canvas">
              <div
                className="cwl-diagram-svg"
                ref={svgHostRef}
                data-testid="diagram-svg"
                style={zoom === 1 && pan.x === 0 && pan.y === 0
                  ? undefined
                  : { transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                onClick={onSvgClick}
              />
              {[...threadsByElement.entries()].map(([elementId, threads]) => {
                const position = dots.get(elementId)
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
                      ariaPressed={openElementId === elementId}
                      data={{ 'data-element': elementId, 'data-resolved': unresolved ? undefined : 'true' }}
                      onClick={() => {
                        setOpenElementId(openElementId === elementId ? null : elementId)
                        if (!showThreads) onToggleThreads?.()
                      }}
                    >
                      {threads.length}
                    </Button>
                  </span>
                )
              })}
            </div>

            {shown === null ? (
              <EmptyState className="cwl-empty" testId="diagram-empty" role="status">
                源码有错误，还没有成功渲染过。
              </EmptyState>
            ) : null}

            <div className="cwl-diagram-minimap" aria-hidden="true">
              <div
                className="cwl-diagram-minimap-vp"
                style={zoom === 1 ? undefined : { transform: `scale(${Math.min(1.6, Math.max(0.4, 1 / zoom))})` }}
              />
            </div>
            <div className="cwl-diagram-hint">点节点跳到源码对应行 · 拖动平移 · 滚轮缩放</div>
            {mode === 'preview' ? errorBanner : null}
          </div>
        </section>

        {showThreads ? (
          <aside className="cwl-diagram-aside" aria-label="批注">
            <div className="cwl-diagram-aside-head">
              <span className="cwl-diagram-meta">批注 · 锚定到节点</span>
              {openElementId === null ? null : (
                <Button
                  variant="ghost"
                  className="cwl-diagram-threads-close"
                  testId="diagram-threads-close"
                  onClick={() => setOpenElementId(null)}
                >
                  关闭
                </Button>
              )}
            </div>

            {draftElement === null ? null : (
              <div className="cwl-diagram-card cwl-diagram-compose" data-testid="diagram-compose">
                <p className="cwl-diagram-compose-title">
                  在元素 {draftElement.elementId}「{draftElement.label}」上写批注
                </p>
                <div className="cwl-att-compose" onPaste={draftAtt.onPaste}>
                <Input
                  label="批注内容"
                  className="cwl-input"
                  testId="diagram-annotation-input"
                  placeholder="写下批注…"
                  value={draftBody}
                  disabled={busy}
                  onValue={setDraftBody}
                  onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) submitAnnotation()
                  }}
                />
                <AttachmentTray pending={draftAtt} disabled={busy} testId="diagram-annotation" />
                </div>
                <div className="cwl-diagram-compose-actions">
                  <Button
                    variant="primary"
                    className="cwl-btn"
                    testId="diagram-annotation-save"
                    disabled={busy || draftAtt.reading || (draftBody.trim() === '' && draftAtt.list.length === 0)}
                    onClick={submitAnnotation}
                  >
                    提交批注
                  </Button>
                  <Button
                    variant="ghost"
                    className="cwl-btn"
                    testId="diagram-annotation-cancel"
                    disabled={busy}
                    onClick={() => {
                      setDraftElement(null)
                      setDraftBody('')
                      setActionError(null)
                    }}
                  >
                    取消
                  </Button>
                </div>
                {actionError === null ? null : <p className="cwl-diagram-error-text" role="alert">{actionError}</p>}
              </div>
            )}

            <div className="cwl-diagram-threads-list" data-testid="diagram-threads">
              {view.threads.map((thread) => (
                <DiagramThread
                  key={thread.threadId}
                  thread={thread}
                  highlighted={thread.threadId === activeThreadId}
                  actions={actions}
                  utcOffsetMinutes={utcOffsetMinutes}
                />
              ))}
            </div>

            {openSuggestionList.map((suggestion) => (
              <DiagramSuggestionCard
                key={suggestion.suggestionId}
                suggestion={suggestion}
                conflict={suggestionLayout.conflicts.includes(suggestion.suggestionId)}
                stale={suggestionLayout.stale.includes(suggestion.suggestionId)}
                topicTitle={topicTitle}
                actions={actions}
              />
            ))}
          </aside>
        ) : null}
      </div>
    </section>
  )
}

function DiagramThread({
  thread,
  highlighted,
  actions,
  utcOffsetMinutes,
}: {
  readonly thread: AnnotationThread
  readonly highlighted: boolean
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}): ReactElement {
  const [reply, setReply] = useState('')
  const att = useAttachments()
  const canReply = !att.reading && (reply.trim() !== '' || att.list.length > 0)
  const [focused, setFocused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
    if (!canReply || actions === null) return
    run(async () => {
      await actions.reply(thread.threadId, reply.trim(), att.list)
      setReply('')
      att.clear()
    })
  }

  const first = thread.comments[0]
  const rest = thread.comments.slice(1)
  const showActions = focused || reply.trim() !== '' || att.list.length > 0

  return (
    <article
      className="cwl-diagram-card"
      data-highlighted={highlighted ? 'true' : undefined}
      data-testid={`diagram-thread-${thread.threadId}`}
    >
      {first === undefined ? null : (
        <>
          <div className="cwl-diagram-card-head">
            <span className="cwl-diagram-av" data-author={first.author}>{AUTHOR_BADGE[first.author]}</span>
            <span className="cwl-diagram-card-author">{AUTHOR_LABEL[first.author]}</span>
            {thread.element === null ? null : (
              <span className="cwl-diagram-meta">{thread.element.label || `元素 ${thread.element.elementId}`}</span>
            )}
          </div>
          <p className="cwl-diagram-card-body">{first.body}</p>
          <AttachmentList items={first.attachments} />
        </>
      )}
      {rest.map((comment) => (
        <div className="cwl-diagram-card-reply" key={comment.commentId}>
          <div className="cwl-diagram-card-head">
            <span className="cwl-diagram-av" data-author={comment.author}>{AUTHOR_BADGE[comment.author]}</span>
            <span className="cwl-diagram-card-author">{AUTHOR_LABEL[comment.author]}</span>
            <span className="cwl-diagram-meta">{formatClock(comment.createdAt, utcOffsetMinutes)}</span>
          </div>
          <p className="cwl-diagram-card-body">{comment.body}</p>
          <AttachmentList items={comment.attachments} />
        </div>
      ))}
      <div className="cwl-diagram-thread-tags">
        {thread.resolved ? <Chip className="cwl-chip" tone="ok">已解决</Chip> : null}
        {thread.anchorStatus === 'stale' ? <Chip className="cwl-chip" tone="warn">元素已改动</Chip> : null}
        {thread.askedAt === null ? null : (
          <Chip className="cwl-chip" tone="model">已请主题修改 · {formatClock(thread.askedAt, utcOffsetMinutes)}</Chip>
        )}
      </div>
      {actions === null || thread.resolved ? null : (
        <div
          className="cwl-diagram-reply-box"
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
          }}
        >
          <div className="cwl-att-compose" onPaste={att.onPaste}>
          <Input
            label="回复批注"
            className="cwl-diagram-reply-input"
            testId={`diagram-reply-${thread.threadId}`}
            placeholder="让主题修改，或回复…"
            value={reply}
            disabled={busy}
            onValue={setReply}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) sendReply()
            }}
          />
          <AttachmentTray pending={att} disabled={busy} testId={`diagram-reply-${thread.threadId}`} />
          </div>
          {showActions ? (
            <div className="cwl-diagram-card-actions">
              <Button
                variant="primary"
                className="cwl-diagram-card-btn cwl-diagram-card-btn-primary"
                testId={`diagram-reply-send-${thread.threadId}`}
                disabled={busy || !canReply}
                onClick={sendReply}
              >
                回复
              </Button>
              {thread.anchorStatus === 'stale' ? null : (
                <Button
                  variant="secondary"
                  className="cwl-diagram-card-btn"
                  testId={`diagram-ask-${thread.threadId}`}
                  disabled={busy}
                  onClick={() => run(() => actions.askTopic(thread.threadId))}
                >
                  让主题修改
                </Button>
              )}
              <Button
                variant="ghost"
                className="cwl-diagram-card-btn"
                testId={`diagram-resolve-${thread.threadId}`}
                disabled={busy}
                onClick={() => run(() => actions.resolveThread(thread.threadId, true))}
              >
                解决
              </Button>
            </div>
          ) : null}
        </div>
      )}
      {error === null ? null : <p className="cwl-diagram-error-text" role="alert">{error}</p>}
    </article>
  )
}

function DiagramSuggestionCard({
  suggestion,
  conflict,
  stale,
  topicTitle,
  actions,
}: {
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
    if (actions === null || busy) return
    setBusy(true)
    setError(null)
    actions.resolveSuggestion(suggestion.suggestionId, accept).then(
      () => setBusy(false),
      (reason: unknown) => {
        setBusy(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  const label = suggestion.author === 'topic' && topicTitle !== null
    ? `${topicTitle} · 建议`
    : `${AUTHOR_LABEL[suggestion.author]} · 建议`

  return (
    <article className="cwl-diagram-card" data-testid={`diagram-suggestion-${suggestion.suggestionId}`}>
      <div className="cwl-diagram-card-head">
        <span className="cwl-diagram-av" data-author={suggestion.author}>{AUTHOR_BADGE[suggestion.author]}</span>
        <span className="cwl-diagram-card-author">{label}</span>
      </div>
      <p
        className="cwl-diagram-card-body"
        onClick={() => setShowDiff((value) => !value)}
        title="点击展开或收起源码改动对照"
      >
        {suggestion.rationale === '' ? `建议修改：${suggestion.anchor.quote}` : suggestion.rationale}
      </p>
      {showDiff ? (
        <div className="cwl-diagram-sugg-diff" data-testid={`suggestion-diff-${suggestion.suggestionId}`}>
          <del className="cwl-anno-del">{suggestion.anchor.quote}</del>
          {suggestion.replacement === '' ? null : <ins className="cwl-anno-ins">{suggestion.replacement}</ins>}
        </div>
      ) : null}
      {conflict || stale ? (
        <div className="cwl-diagram-thread-tags">
          {conflict ? <Chip className="cwl-chip" tone="warn" testId={`suggestion-conflict-${suggestion.suggestionId}`}>与前一条重叠，先处理前一条</Chip> : null}
          {stale ? <Chip className="cwl-chip" tone="warn">原文已找不到</Chip> : null}
        </div>
      ) : null}
      <div className="cwl-diagram-card-actions">
        <Button
          variant="secondary"
          className="cwl-diagram-card-btn"
          testId={`suggestion-reject-${suggestion.suggestionId}`}
          disabled={actions === null || busy}
          onClick={() => decide(false)}
        >
          拒绝
        </Button>
        <Button
          variant="primary"
          className="cwl-diagram-card-btn cwl-diagram-card-btn-primary"
          testId={`suggestion-accept-${suggestion.suggestionId}`}
          disabled={actions === null || busy || conflict || stale}
          onClick={() => decide(true)}
        >
          接受
        </Button>
      </div>
      {error === null ? null : <p className="cwl-diagram-error-text" role="alert">{error}</p>}
    </article>
  )
}
