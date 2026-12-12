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
import { EditorView, keymap } from '@codemirror/view'
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { Tooltip } from '../shared/ui/tooltip.tsx'
import { applyFormat, blockSource, replaceBlock, type MarkdownFormat } from './block-edit.ts'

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
  readonly format: MarkdownFormat
  readonly label: string
  readonly glyph: string
}

/** 没有共享图标集，按工单用文字；每个按钮都有 Tooltip 说明。 */
const FORMAT_BUTTONS: readonly FormatButton[] = [
  { format: 'bold', label: '粗体', glyph: 'B' },
  { format: 'italic', label: '斜体', glyph: 'I' },
  { format: 'code', label: '行内代码', glyph: '代码' },
  { format: 'link', label: '链接', glyph: '链接' },
  { format: 'heading', label: '标题', glyph: 'H2' },
  { format: 'bullet', label: '无序列表', glyph: '•' },
  { format: 'ordered', label: '有序列表', glyph: '1.' },
  { format: 'quote', label: '引用', glyph: '引用' },
]

function inlineFormatContent(format: MarkdownFormat): ReactElement | string {
  switch (format) {
    case 'heading':
      return '正文 ▾'
    case 'bold':
      return 'B'
    case 'italic':
      return 'I'
    case 'code':
      return '{ }'
    case 'bullet':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5" />
        </svg>
      )
    case 'link':
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" />
        </svg>
      )
    case 'ordered':
      return '1.'
    case 'quote':
      return '❝'
  }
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

export function BlockEditor({
  text,
  revision,
  lineStart,
  lineEnd,
  variant = 'card',
  onSave,
  onCancel,
}: BlockEditorProps): ReactElement {
  const initialSource = blockSource(text, lineStart, lineEnd)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const initialRef = useRef(initialSource)
  const [dirty, setDirty] = useState(false)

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

  formatRef.current = (format) => {
    const view = viewRef.current
    if (view === null) return
    const state = view.state
    const result = applyFormat(
      state.doc.toString(),
      { from: state.selection.main.from, to: state.selection.main.to },
      format,
    )
    view.dispatch({
      changes: { from: 0, to: state.doc.length, insert: result.source },
      selection: { anchor: result.selection.from, head: result.selection.to },
    })
    view.focus()
  }

  useEffect(() => {
    const parent = hostRef.current
    if (parent === null) return
    let disposed = false
    const state = EditorState.create({
      doc: initialRef.current,
      extensions: [
        markdown(),
        history(),
        bracketMatching(),
        keymap.of([
          { key: 'Mod-Enter', run: () => { saveRef.current(); return true } },
          { key: 'Escape', run: () => { cancelRef.current(); return true } },
          { key: 'Mod-b', run: () => { formatRef.current('bold'); return true } },
          { key: 'Mod-i', run: () => { formatRef.current('italic'); return true } },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.lineWrapping,
        variant === 'inline' ? INLINE_EDITOR_THEME : EDITOR_THEME,
        EditorView.contentAttributes.of({
          'aria-label': '块内 Markdown 编辑',
          'data-testid': 'block-editor-input',
          spellcheck: 'false',
        }),
        EditorView.updateListener.of((update) => {
          if (disposed || !update.docChanged) return
          setDirty(update.state.doc.toString() !== initialRef.current)
        }),
      ],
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

  if (variant === 'inline') {
    const inlineOrder: readonly MarkdownFormat[] = ['heading', 'bold', 'italic', 'code', 'bullet', 'link', 'ordered', 'quote']
    const buttonByFormat = new Map(FORMAT_BUTTONS.map((item) => [item.format, item]))
    return (
      <div
        className="cwl-block-editor cwl-block-editor-inline"
        data-testid="block-editor"
        data-line-start={lineStart}
        data-line-end={lineEnd}
        data-revision={revision}
      >
        <div className="cwl-block-editor-toolbar cwl-block-editor-toolbar-float" role="toolbar" aria-label="Markdown 格式">
          {inlineOrder.map((format) => {
            const item = buttonByFormat.get(format)
            if (item === undefined) return null
            const extra = format === 'heading'
              ? ' cwl-be-tb-wide'
              : format === 'bold'
                ? ' cwl-be-tb-bold'
                : format === 'italic'
                  ? ' cwl-be-tb-italic'
                  : format === 'code'
                    ? ' cwl-be-tb-mono'
                    : ''
            return (
              <Button
                key={item.format}
                variant="ghost"
                className={`cwl-be-tb${extra}`}
                testId={`block-format-${item.format}`}
                ariaLabel={`格式化：${item.label}`}
                onClick={() => formatRef.current(item.format)}
              >
                <Tooltip label={item.label}>
                  <span>{inlineFormatContent(item.format)}</span>
                </Tooltip>
              </Button>
            )
          })}
          <span className="cwl-be-sep" aria-hidden="true" />
          <Button
            variant="ghost"
            className="cwl-be-action cwl-be-action-cancel"
            testId="block-cancel"
            ariaLabel="取消编辑（Escape）"
            onClick={() => cancelRef.current()}
          >
            取消
          </Button>
          <Button
            variant="ghost"
            className="cwl-be-action cwl-be-action-save"
            testId="block-save"
            ariaLabel="保存编辑（Mod-Enter）"
            onClick={() => saveRef.current()}
          >
            保存
          </Button>
        </div>
        <div className="cwl-block-editor-host cwl-block-editor-host-inline" ref={hostRef} />
        {dirty ? <span className="cwl-block-editor-dirty cwl-block-editor-dirty-inline" data-testid="block-editor-dirty">未保存</span> : null}
      </div>
    )
  }

  return (
    <div
      className="cwl-block-editor"
      data-testid="block-editor"
      data-line-start={lineStart}
      data-line-end={lineEnd}
      data-revision={revision}
    >
      <div className="cwl-block-editor-toolbar" role="toolbar" aria-label="Markdown 格式">
        {FORMAT_BUTTONS.map((item) => (
          <Button
            key={item.format}
            variant="ghost"
            className="cwl-btn cwl-block-editor-format"
            testId={`block-format-${item.format}`}
            ariaLabel={`格式化：${item.label}`}
            onClick={() => formatRef.current(item.format)}
          >
            <Tooltip label={item.label}>
              <span
                className={item.format === 'bold'
                  ? 'cwl-block-editor-glyph cwl-block-editor-glyph-bold'
                  : item.format === 'italic'
                    ? 'cwl-block-editor-glyph cwl-block-editor-glyph-italic'
                    : 'cwl-block-editor-glyph'}
              >
                {item.glyph}
              </span>
            </Tooltip>
          </Button>
        ))}
      </div>
      <div className="cwl-block-editor-host" ref={hostRef} />
      <div className="cwl-block-editor-footer">
        <span className="cwl-block-editor-hint">Mod-Enter 保存 · Escape 取消</span>
        <div className="cwl-block-editor-actions">
          <Button
            variant="ghost"
            className="cwl-btn cwl-block-editor-cancel"
            testId="block-cancel"
            onClick={() => cancelRef.current()}
          >
            取消
          </Button>
          <Button
            variant="primary"
            className="cwl-btn cwl-block-editor-save"
            testId="block-save"
            onClick={() => saveRef.current()}
          >
            保存
          </Button>
        </div>
      </div>
      {dirty ? <span className="cwl-block-editor-dirty" data-testid="block-editor-dirty">未保存</span> : null}
    </div>
  )
}
