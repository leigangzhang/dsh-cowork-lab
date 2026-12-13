/**
 * 块内编辑器（T-0031）：点开一个块后，用 CodeMirror 6 编辑它的 Markdown 源码行。
 *
 * 组件是独立的，还没接进 `work-item-tab.tsx`（Claude 在那边写批注层）。保存时：
 * `onSave(replaceBlock(text, lineStart, lineEnd, draft), revision)`；内容没变等同取消。
 * 工具条只放 Markdown 能表达的格式，外观全部走 `var(--cwk-*)`（样式在 block-editor-styles.ts）。
 */
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { bracketMatching } from '@codemirror/language'
import { markdown } from '@codemirror/lang-markdown'
import { EditorState, type Extension } from '@codemirror/state'
import { EditorView, keymap, type ViewUpdate } from '@codemirror/view'
import { Fragment, useEffect, useRef, useState, type ReactElement, type RefObject } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { Tooltip } from '../shared/ui/tooltip.tsx'
import {
  applyFormat,
  blockSource,
  formatStateAt,
  replaceBlock,
  setHeading,
  type EditorSelection,
  type FormatResult,
  type FormatState,
  type MarkdownFormat,
} from './block-edit.ts'

/** 编辑器外观：字体跟阅读态正文一致，透明底、无外框阴影，最少 3 行高。 */
const EDITOR_THEME: Extension = EditorView.theme({
  '&': {
    color: 'var(--cwk-ink)',
    backgroundColor: 'transparent',
    fontSize: '13px',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'inherit',
    lineHeight: '1.75',
    overflow: 'visible',
  },
  '.cm-content': {
    padding: '2px 0',
    minHeight: 'calc(3 * 1.75em)',
    caretColor: 'var(--cwk-accent)',
  },
  '.cm-line': { padding: '0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--cwk-accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--cwk-accentSoft)',
  },
  '.cm-gutters': { display: 'none' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--cwk-accentSoft)',
    outline: '1px solid var(--cwk-accent)',
  },
})

/** 块内嵌入式编辑器外观（工作项编辑态）：与纸面正文 14px / 1.75 对齐，不撑开额外空行。 */
const INLINE_EDITOR_THEME: Extension = EditorView.theme({
  '&': {
    color: 'var(--cwk-ink)',
    backgroundColor: 'transparent',
    fontSize: '14px',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'inherit',
    lineHeight: '1.75',
    overflow: 'visible',
  },
  '.cm-content': {
    padding: '0',
    minHeight: '1.75em',
    caretColor: 'var(--cwk-accent)',
  },
  '.cm-line': { padding: '0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--cwk-accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--cwl-selected)',
  },
  '.cm-gutters': { display: 'none' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--cwk-accentSoft)',
    outline: '1px solid var(--cwk-accent)',
  },
})

interface FormatButton {
  readonly format: Exclude<MarkdownFormat, 'heading'>
  readonly label: string
  readonly content: ReactElement | string
  readonly className?: string
}

const icon = (d: string): ReactElement => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <path d={d} />
  </svg>
)

/** 工具条分组：行内 / 段落 / 插入。只放 Markdown 能表达的格式。 */
const FORMAT_GROUPS: ReadonlyArray<readonly FormatButton[]> = [
  [
    { format: 'bold', label: '粗体', content: 'B', className: 'cwl-be-tb-bold' },
    { format: 'italic', label: '斜体', content: 'I', className: 'cwl-be-tb-italic' },
    { format: 'strike', label: '删除线', content: 'S', className: 'cwl-be-tb-strike' },
    { format: 'code', label: '行内代码', content: '{ }', className: 'cwl-be-tb-mono' },
    { format: 'link', label: '链接', content: icon('M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1') },
  ],
  [
    { format: 'bullet', label: '无序列表', content: icon('M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5') },
    { format: 'ordered', label: '有序列表', content: '1.' },
    { format: 'task', label: '任务清单', content: icon('M4 4h16v16H4zM8 12l3 3 5-6') },
    { format: 'quote', label: '引用', content: '❝' },
  ],
  [
    { format: 'image', label: '图片', content: icon('M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.5') },
    { format: 'codeblock', label: '代码块', content: icon('M8 7l-5 5 5 5M16 7l5 5-5 5') },
    { format: 'table', label: '表格', content: icon('M4 5h16v14H4zM4 10h16M10 5v14') },
    { format: 'divider', label: '分隔线', content: icon('M4 12h16') },
  ],
]

const HEADING_LABELS = ['正文', '标题 1', '标题 2', '标题 3'] as const
const headingLabel = (level: number): string => HEADING_LABELS[level] ?? `标题 ${level}`

interface ToolbarProps {
  readonly state: FormatState
  readonly onFormat: (format: MarkdownFormat) => void
  readonly onHeading: (level: number) => void
}

/** 两种外观共用的格式按钮；段落样式是下拉，当前格式亮起。 */
function FormatTools({ state, onFormat, onHeading }: ToolbarProps): ReactElement {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <>
      <span
        className="cwl-be-style"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setMenuOpen(false)
        }}
      >
        <Button
          variant="ghost"
          className="cwl-be-tb cwl-be-tb-wide"
          testId="block-format-heading"
          ariaLabel={`段落样式：${headingLabel(state.heading)}`}
          ariaExpanded={menuOpen}
          onClick={() => setMenuOpen((value) => !value)}
        >
          {headingLabel(state.heading)} ▾
        </Button>
        {menuOpen ? (
          <span className="cwl-be-menu" role="menu">
            {HEADING_LABELS.map((label, level) => (
              <button
                key={label}
                type="button"
                role="menuitemradio"
                aria-checked={state.heading === level}
                className="cwl-be-menu-item"
                data-testid={`block-style-${level}`}
                onClick={() => {
                  setMenuOpen(false)
                  onHeading(level)
                }}
              >
                {label}
              </button>
            ))}
          </span>
        ) : null}
      </span>
      {FORMAT_GROUPS.map((group, index) => (
        <Fragment key={index}>
          <span className="cwl-be-sep" aria-hidden="true" />
          {group.map((item) => (
            <Button
              key={item.format}
              variant="ghost"
              className={`cwl-be-tb${item.className === undefined ? '' : ` ${item.className}`}`}
              testId={`block-format-${item.format}`}
              ariaLabel={`格式化：${item.label}`}
              ariaPressed={state.active.has(item.format)}
              onClick={() => onFormat(item.format)}
            >
              <Tooltip label={item.label}>
                <span>{item.content}</span>
              </Tooltip>
            </Button>
          ))}
        </Fragment>
      ))}
    </>
  )
}

export interface BlockEditorProps {
  /** 整篇工作项文本。 */
  readonly text: string
  /** 当前版本号；保存时原样回给 onSave 作为 baseRevision。 */
  readonly revision: number
  /** 要编辑的块在全文中的行范围（1 起、闭区间）。 */
  readonly lineStart: number
  readonly lineEnd: number
  /** card：独立演示卡片样式；inline：工作项编辑态悬浮工具条 + 无撑高内联编辑。 */
  readonly variant?: 'card' | 'inline'
  /** 保存整篇新文本；内容没变时不会调用（等同取消）。 */
  readonly onSave: (nextText: string, baseRevision: number) => void
  readonly onCancel: () => void
}

interface EditorExtensionsOptions {
  readonly variant: 'card' | 'inline'
  readonly onSave: () => void
  readonly onCancel: () => void
  readonly onFormat: (format: MarkdownFormat) => void
  readonly onUpdate: (update: ViewUpdate) => void
}

/** 编辑器扩展：Markdown、历史、括号匹配、快捷键、换行、主题、DOM 属性与更新监听。 */
function buildEditorExtensions(options: EditorExtensionsOptions): Extension[] {
  return [
    markdown(),
    history(),
    bracketMatching(),
    keymap.of([
      { key: 'Mod-Enter', run: () => { options.onSave(); return true } },
      { key: 'Escape', run: () => { options.onCancel(); return true } },
      { key: 'Mod-b', run: () => { options.onFormat('bold'); return true } },
      { key: 'Mod-i', run: () => { options.onFormat('italic'); return true } },
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    EditorView.lineWrapping,
    options.variant === 'inline' ? INLINE_EDITOR_THEME : EDITOR_THEME,
    EditorView.contentAttributes.of({
      'aria-label': '块内 Markdown 编辑',
      'data-testid': 'block-editor-input',
      'spellcheck': 'false',
    }),
    EditorView.updateListener.of(options.onUpdate),
  ]
}

/** 块内编辑器的状态、ref 与命令；生命周期只跟挂载有关，父组件重渲染不能重建状态。 */
function useBlockEditorState(
  text: string,
  revision: number,
  lineStart: number,
  lineEnd: number,
  variant: 'card' | 'inline',
  onSave: (nextText: string, baseRevision: number) => void,
  onCancel: () => void,
) {
  const initialSource = blockSource(text, lineStart, lineEnd)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const initialRef = useRef(initialSource)
  const [dirty, setDirty] = useState(false)
  const [formatState, setFormatState] = useState<FormatState>(() => formatStateAt(initialSource, { from: 0, to: 0 }))

  // 回调与 props 走 ref：编辑器的生命周期只跟挂载有关，父组件重渲染不能重建状态。
  const propsRef = useRef({ text, revision, lineStart, lineEnd, onSave, onCancel })
  propsRef.current = { text, revision, lineStart, lineEnd, onSave, onCancel }
  const saveRef = useRef<() => void>(() => {})
  const cancelRef = useRef<() => void>(() => {})
  const formatRef = useRef<(format: MarkdownFormat) => void>(() => {})

  cancelRef.current = () => propsRef.current.onCancel()

  saveRef.current = () => {
    const view = viewRef.current
    if (view === null) return
    const draft = view.state.doc.toString()
    const props = propsRef.current
    if (draft === initialRef.current) {
      props.onCancel()
      return
    }
    props.onSave(replaceBlock(props.text, props.lineStart, props.lineEnd, draft), props.revision)
  }

  const transform = (change: (source: string, selection: EditorSelection) => FormatResult): void => {
    const view = viewRef.current
    if (view === null) return
    const state = view.state
    const result = change(state.doc.toString(), { from: state.selection.main.from, to: state.selection.main.to })
    view.dispatch({
      changes: { from: 0, to: state.doc.length, insert: result.source },
      selection: { anchor: result.selection.from, head: result.selection.to },
    })
    view.focus()
  }
  formatRef.current = (format) => transform((source, selection) => applyFormat(source, selection, format))
  const applyHeading = (level: number): void => transform((source, selection) => setHeading(source, selection, level))

  useEffect(() => {
    const parent = hostRef.current
    if (parent === null) return
    let disposed = false
    const state = EditorState.create({
      doc: initialRef.current,
      extensions: buildEditorExtensions({
        variant,
        onSave: () => saveRef.current(),
        onCancel: () => cancelRef.current(),
        onFormat: (format) => formatRef.current(format),
        onUpdate: (update) => {
          if (disposed || !(update.docChanged || update.selectionSet)) return
          const { from, to } = update.state.selection.main
          setFormatState(formatStateAt(update.state.doc.toString(), { from, to }))
          if (update.docChanged) setDirty(update.state.doc.toString() !== initialRef.current)
        },
      }),
    })
    const view = new EditorView({ state, parent })
    viewRef.current = view
    view.focus()
    return () => {
      disposed = true
      view.destroy()
      viewRef.current = null
    }
  }, [variant])

  return {
    hostRef,
    dirty,
    formatState,
    save: (): void => saveRef.current(),
    cancel: (): void => cancelRef.current(),
    onFormat: (format: MarkdownFormat): void => formatRef.current(format),
    onHeading: applyHeading,
  }
}

interface EditorLayoutProps {
  readonly hostRef: RefObject<HTMLDivElement>
  readonly tools: ReactElement
  readonly dirty: boolean
  readonly lineStart: number
  readonly lineEnd: number
  readonly revision: number
  readonly onSave: () => void
  readonly onCancel: () => void
}

/** inline：工作项编辑态悬浮工具条 + 无撑高内联编辑。 */
function InlineEditorLayout(props: EditorLayoutProps): ReactElement {
  return (
    <div
      className="cwl-block-editor cwl-block-editor-inline"
      data-testid="block-editor"
      data-line-start={props.lineStart}
      data-line-end={props.lineEnd}
      data-revision={props.revision}
    >
      <div
        className="cwl-block-editor-toolbar cwl-block-editor-toolbar-float"
        role="toolbar"
        aria-label="Markdown 格式"
        onMouseDown={(event) => event.preventDefault()}
      >
        {props.tools}
        <span className="cwl-be-actions">
          <Button
            variant="ghost"
            className="cwl-be-action cwl-be-action-cancel"
            testId="block-cancel"
            ariaLabel="取消编辑（Escape）"
            onClick={props.onCancel}
          >
            取消
          </Button>
          <Button
            variant="ghost"
            className="cwl-be-action cwl-be-action-save"
            testId="block-save"
            ariaLabel="保存编辑（Mod-Enter）"
            onClick={props.onSave}
          >
            保存
          </Button>
        </span>
      </div>
      <div className="cwl-block-editor-host cwl-block-editor-host-inline" ref={props.hostRef} />
      {props.dirty ? <span className="cwl-block-editor-dirty cwl-block-editor-dirty-inline" data-testid="block-editor-dirty">未保存</span> : null}
    </div>
  )
}

/** card：独立演示卡片样式。 */
function CardEditorLayout(props: EditorLayoutProps): ReactElement {
  return (
    <div
      className="cwl-block-editor"
      data-testid="block-editor"
      data-line-start={props.lineStart}
      data-line-end={props.lineEnd}
      data-revision={props.revision}
    >
      <div className="cwl-block-editor-toolbar" role="toolbar" aria-label="Markdown 格式" onMouseDown={(event) => event.preventDefault()}>
        {props.tools}
      </div>
      <div className="cwl-block-editor-host" ref={props.hostRef} />
      <div className="cwl-block-editor-footer">
        <span className="cwl-block-editor-hint">Mod-Enter 保存 · Escape 取消</span>
        <div className="cwl-block-editor-actions">
          <Button
            variant="ghost"
            className="cwl-btn cwl-block-editor-cancel"
            testId="block-cancel"
            onClick={props.onCancel}
          >
            取消
          </Button>
          <Button
            variant="primary"
            className="cwl-btn cwl-block-editor-save"
            testId="block-save"
            onClick={props.onSave}
          >
            保存
          </Button>
        </div>
      </div>
      {props.dirty ? <span className="cwl-block-editor-dirty" data-testid="block-editor-dirty">未保存</span> : null}
    </div>
  )
}

export function BlockEditor({
  text,
  revision,
  lineStart,
  lineEnd,
  variant = 'card',
  onSave,
  onCancel,
}: BlockEditorProps): ReactElement {
  const editor = useBlockEditorState(text, revision, lineStart, lineEnd, variant, onSave, onCancel)
  const tools = (
    <FormatTools state={editor.formatState} onFormat={editor.onFormat} onHeading={editor.onHeading} />
  )
  const layout: EditorLayoutProps = {
    hostRef: editor.hostRef,
    tools,
    dirty: editor.dirty,
    lineStart,
    lineEnd,
    revision,
    onSave: editor.save,
    onCancel: editor.cancel,
  }

  if (variant === 'inline') return <InlineEditorLayout {...layout} />
  return <CardEditorLayout {...layout} />
}
