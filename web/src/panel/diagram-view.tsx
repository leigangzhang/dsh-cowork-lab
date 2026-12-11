/**
 * 图表工作项（P6，T-0039；T-0050 源码可编辑）：预览 / 分栏 / 源码 / 修订。
 *
 * - 预览：Pele `render(source, { links: false, images: false, idPrefix })` 出 SVG；颜色经
 *   `--pele-*` 变量接 `--cwk-*` token。渲染失败保留上一次成功的 SVG（降低不透明度）。
 * - 分栏：左源码（CodeMirror，可编辑）、右预览；宽屏（窗口 ≥ 1200px）默认分栏，窄屏默认预览。
 * - 源码：Mermaid 源码可编辑，语法高亮在 mermaid-language.ts；输入停顿 300ms 后重渲染预览。
 *   未保存时出现「保存 / 放弃」，保存走 workItemActions.revise；版本落后只报错，不自动覆盖。
 * - 光标所在行用核心 `elementsAtLine` 高亮 SVG 元素。
 * - 双向定位：点 SVG 的 data-id 元素（节点 / 分组 / 连线），用核心 `resolveDiagramElement` 找回元素，
 *   源码滚到 defineLine 并高亮元素的全部 lines。映射按编辑器里的当前文本算。
 * - 元素批注：选中元素后详情条出现「批注」；已有批注在元素旁画点，点开显示讨论串。
 * - 修订：文字建议沿用 markdown 的 SuggestionView 看源码。
 *
 * 核心的 `diagramSourceMap` / `elementsAtLine` / `resolveDiagramElement` 是唯一的源码映射来源，
 * 这里不另解析 Mermaid。
 */
import {
  EditorState,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Extension,
} from '@codemirror/state'
import {
  Decoration,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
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
  type ReactElement,
} from 'react'
import type { AnnotationThread, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import {
  diagramSourceMap,
  elementsAtLine,
  resolveDiagramElement,
  WorkItemError,
  type DiagramElement,
} from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { Input } from '../shared/ui/field.tsx'
import { formatClock } from './plan-view-data.ts'
import { SuggestionView } from './suggestion-view.tsx'
import { mermaidToCanvasScene } from './diagram-to-canvas.ts'
import { openWorkItem } from '../host/host-sim.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'
import { mermaid } from './mermaid-language.ts'

export const DIAGRAM_VIEW_MODES = [
  { id: 'preview', label: '预览' },
  { id: 'split', label: '分栏' },
  { id: 'source', label: '源码' },
  { id: 'review', label: '修订' },
] as const
export type DiagramViewMode = (typeof DIAGRAM_VIEW_MODES)[number]['id']

/** 分栏的宽屏阈值；窄于它默认预览。 */
const SPLIT_MIN_WIDTH = 1200
const SOURCE_ID_PREFIX = 'cwl-dg-'
/** 编辑源码时预览的防抖；输入停顿后再渲染，避免每敲一个字符都重排 SVG。 */
const PREVIEW_DEBOUNCE_MS = 300

const AUTHOR_LABEL: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '主题', master: '主控' }
const KIND_LABEL: Readonly<Record<DiagramElement['kind'], string>> = {
  node: '节点',
  cluster: '分组',
  edge: '连线',
  participant: '参与者',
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

function renderDiagram(source: string, idPrefix: string): RenderState {
  try {
    const result = render(source, { links: false, images: false, idPrefix })
    return { ok: true, svg: result.svg, type: result.type }
  } catch (error) {
    if (error instanceof PeleError) {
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

/** 源码行高亮：只由选中的元素（或错误行）驱动。 */
const setSourceHighlight = StateEffect.define<readonly number[]>()

const sourceHighlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(setSourceHighlight)) continue
      const builder = new RangeSetBuilder<Decoration>()
      const lines = [...new Set(effect.value)]
        .filter((line) => Number.isInteger(line) && line >= 1 && line <= transaction.state.doc.lines)
        .sort((left, right) => left - right)
      for (const lineNumber of lines) {
        const line = transaction.state.doc.line(lineNumber)
        builder.add(line.from, line.from, Decoration.line({ class: 'cwl-diagram-src-hl' }))
      }
      next = builder.finish()
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field),
})

const SOURCE_THEME: Extension = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--cwk-ink)',
    backgroundColor: 'transparent',
    fontSize: '12px',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    lineHeight: '1.6',
    overflow: 'auto',
  },
  '.cm-content': { padding: '8px 0', caretColor: 'var(--cwk-accent)' },
  '.cm-line': { padding: '0 8px' },
  '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--cwk-soft)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--cwk-accent) 7%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--cwk-accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--cwk-accentSoft)',
  },
})

export interface DiagramViewProps {
  readonly view: WorkItemView
  /** null：只读（没有接上命令）。 */
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}

export function DiagramView({ view, actions, utcOffsetMinutes }: DiagramViewProps): ReactElement {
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
  const sectionRef = useRef<HTMLElement | null>(null)
  const modeChosenRef = useRef(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [highlightIds, setHighlightIds] = useState<readonly string[]>([])
  const [sourceLines, setSourceLines] = useState<readonly number[]>([])
  const [scrollLine, setScrollLine] = useState<number | null>(null)
  const [openElementId, setOpenElementId] = useState<string | null>(null)
  const [draftElement, setDraftElement] = useState<DiagramElement | null>(null)
  const [draftBody, setDraftBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [converting, setConverting] = useState(false)
  const [convertError, setConvertError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [lastGood, setLastGood] = useState<{ readonly svg: string; readonly type: string } | null>(null)
  const [savedRevision, setSavedRevision] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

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

  // 「宽屏默认分栏」按工作项面板自己的宽度判断；宿主把标签放宽到 ≥1200px 时自动切分栏。
  useLayoutEffect(() => {
    const section = sectionRef.current
    if (section === null) return undefined
    const measure = (): void => {
      if (modeChosenRef.current) return
      setMode(section.clientWidth >= SPLIT_MIN_WIDTH ? 'split' : 'preview')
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

  const shown = attempt.ok ? attempt : lastGood
  const stale = !attempt.ok && lastGood !== null
  const markup = shown?.svg ?? ''
  const openSuggestions = view.suggestions.filter((suggestion) => suggestion.status === 'open').length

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
    for (const node of host.querySelectorAll<SVGElement>('[data-id]')) {
      const dataId = node.getAttribute('data-id')
      if (dataId === null) continue
      const element = resolveDiagramElement(map, dataId)
      if (element !== null && wanted.has(element.elementId)) node.setAttribute('data-highlighted', 'true')
      else node.removeAttribute('data-highlighted')
    }
  }, [markup, map, highlightIds])

  const selectElement = (element: DiagramElement): void => {
    setSelectedId(element.elementId)
    setHighlightIds([element.elementId])
    setSourceLines(element.lines)
    setScrollLine(element.defineLine)
    setOpenElementId(null)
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
    editor.dispatch({ effects: setSourceHighlight.of(sourceLinesRef.current) })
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

  // 从预览 / 修订切到分栏 / 源码时，CodeMirror 需要重新量一次宽度。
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
  }, [threadsByElement, map, markup, mode])

  const selected = selectedId === null
    ? null
    : map.elements.find((element) => element.elementId === selectedId) ?? null
  const openThreads = openElementId === null ? [] : threadsByElement.get(openElementId) ?? []

  const submitAnnotation = (): void => {
    if (draftElement === null || actions === null) return
    const body = draftBody.trim()
    if (body === '') return
    setBusy(true)
    setActionError(null)
    actions.addElementAnnotation(
      { elementId: draftElement.elementId, label: draftElement.label, revision: item.revision },
      body,
    ).then(
      () => {
        setBusy(false)
        setDraftElement(null)
        setDraftBody('')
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

  return (
    <section className="cwl-diagram" data-testid="diagram-view" data-mode={mode} ref={sectionRef}>
      <div className="cwl-panel-tabs cwl-diagram-modes" role="tablist" aria-label="图表视图">
        {DIAGRAM_VIEW_MODES.map((entry) => (
          <Button
            key={entry.id}
            role="tab"
            variant="ghost"
            className="cwl-panel-tab"
            testId={`diagram-mode-${entry.id}`}
            ariaSelected={mode === entry.id}
            onClick={() => chooseMode(entry.id)}
          >
            {entry.id === 'review' && openSuggestions > 0 ? `${entry.label} ${openSuggestions}` : entry.label}
          </Button>
        ))}
        <Button
          variant="secondary"
          className="cwl-btn cwl-diagram-convert"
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

      {convertError === null ? null : (
        <p className="cwl-diagram-error-text cwl-diagram-convert-error" role="alert" data-testid="diagram-convert-error">
          {convertError}
        </p>
      )}
      <div className="cwl-diagram-body" data-mode={mode}>
        {attempt.ok ? null : (
          <Button
            variant="ghost"
            className="cwl-diagram-error"
            testId="diagram-error"
            ariaLabel={`图表错误：${failureText(attempt)}`}
            onClick={() => {
              chooseMode('source')
              setHighlightIds(
                attempt.line > 0 ? elementsAtLine(diagramSourceMap(previewSource), attempt.line) : [],
              )
              setSourceLines(attempt.line > 0 ? [attempt.line] : [])
              setScrollLine(attempt.line > 0 ? attempt.line : null)
            }}
          >
            <span className="cwl-diagram-error-title">{failureText(attempt)}</span>
            <span className="cwl-diagram-error-message">
              点这里跳到源码；{stale ? '上一次成功的预览保留在下方。' : '修改源码后重新渲染。'}
            </span>
          </Button>
        )}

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
                setOpenElementId(null)
              }}
            >
              批注
            </Button>
          </div>
        )}

        <div className="cwl-diagram-panes" hidden={mode === 'review'}>
          <section className="cwl-diagram-pane" data-testid="diagram-source-pane" hidden={mode === 'preview'}>
            <div className="cwl-diagram-pane-h" data-testid="diagram-source-title">源码 · Mermaid</div>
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
          </section>
          <section className="cwl-diagram-pane" data-testid="diagram-preview-pane" hidden={mode === 'source'}>
            <div className="cwl-diagram-pane-h">预览</div>
            <div className="cwl-diagram-preview" data-testid="diagram-preview" data-stale={stale ? 'true' : undefined}>
              <div className="cwl-diagram-canvas">
                <div className="cwl-diagram-svg" ref={svgHostRef} data-testid="diagram-svg" onClick={onSvgClick} />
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
                        onClick={() => setOpenElementId(openElementId === elementId ? null : elementId)}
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
            </div>
          </section>
        </div>

        {mode === 'review' ? (
          <div className="cwl-diagram-review">
            <SuggestionView view={view} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
          </div>
        ) : null}

        {openElementId === null ? null : (
          <section className="cwl-diagram-threads" data-testid="diagram-threads">
            <header className="cwl-diagram-threads-h">
              <span className="cwl-diagram-threads-title">元素 {openElementId} 的批注</span>
              <Button
                variant="ghost"
                className="cwl-btn cwl-diagram-threads-close"
                testId="diagram-threads-close"
                onClick={() => setOpenElementId(null)}
              >
                关闭
              </Button>
            </header>
            {openThreads.length === 0 ? <p className="cwl-diagram-detail-label">还没有批注。</p> : null}
            {openThreads.map((thread) => (
              <DiagramThread
                key={thread.threadId}
                thread={thread}
                actions={actions}
                utcOffsetMinutes={utcOffsetMinutes}
              />
            ))}
          </section>
        )}

        {draftElement === null ? null : (
          <div className="cwl-diagram-compose" data-testid="diagram-compose">
            <p className="cwl-diagram-compose-title">
              在元素 {draftElement.elementId}「{draftElement.label}」上写批注
            </p>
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
            <div className="cwl-diagram-compose-actions">
              <Button
                variant="primary"
                className="cwl-btn"
                testId="diagram-annotation-save"
                disabled={busy || draftBody.trim() === ''}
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
      </div>
    </section>
  )
}

function DiagramThread({
  thread,
  actions,
  utcOffsetMinutes,
}: {
  readonly thread: AnnotationThread
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}): ReactElement {
  const [reply, setReply] = useState('')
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
    const body = reply.trim()
    if (body === '' || actions === null) return
    run(async () => {
      await actions.reply(thread.threadId, body)
      setReply('')
    })
  }

  return (
    <article className="cwl-diagram-thread" data-testid={`diagram-thread-${thread.threadId}`}>
      {thread.comments.map((comment) => (
        <div className="cwl-anno-comment" key={comment.commentId}>
          <p className="cwl-anno-comment-head">
            <span className="cwl-anno-author" data-author={comment.author}>{AUTHOR_LABEL[comment.author]}</span>
            <span className="cwl-anno-time">{formatClock(comment.createdAt, utcOffsetMinutes)}</span>
          </p>
          <p className="cwl-anno-body">{comment.body}</p>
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
        <div className="cwl-anno-compose">
          <Input
            label="回复批注"
            className="cwl-input"
            testId={`diagram-reply-${thread.threadId}`}
            placeholder="回复…"
            value={reply}
            disabled={busy}
            onValue={setReply}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) sendReply()
            }}
          />
          <div className="cwl-anno-actions">
            <Button
              variant="primary"
              className="cwl-btn"
              testId={`diagram-reply-send-${thread.threadId}`}
              disabled={busy || reply.trim() === ''}
              onClick={sendReply}
            >
              回复
            </Button>
            {thread.anchorStatus === 'stale' ? null : (
              <Button
                variant="secondary"
                className="cwl-btn"
                testId={`diagram-ask-${thread.threadId}`}
                disabled={busy}
                onClick={() => run(() => actions.askTopic(thread.threadId))}
              >
                让主题修改
              </Button>
            )}
            <Button
              variant="ghost"
              className="cwl-btn"
              testId={`diagram-resolve-${thread.threadId}`}
              disabled={busy}
              onClick={() => run(() => actions.resolveThread(thread.threadId, true))}
            >
              解决
            </Button>
          </div>
        </div>
      )}
      {error === null ? null : <p className="cwl-diagram-error-text" role="alert">{error}</p>}
    </article>
  )
}
