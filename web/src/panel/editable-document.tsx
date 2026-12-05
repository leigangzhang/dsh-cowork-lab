/**
 * 工作项编辑态（P4，Claude 接入 T-0031 的 BlockEditor）：按 Markdown 顶层块切开，每块用宿主 MarkdownText 渲染；
 * 点一块原位换成 BlockEditor 编辑它的源码行，保存走 revise（baseRevision 过期被拒时提示重新打开）。
 * 顶层块取 markdown-it 顶层 token 的行范围，代码块里的空行不会把块切开。
 */
import MarkdownIt from 'markdown-it'
import { useMemo, useState, type ReactElement } from 'react'
import type { WorkItemView } from '../../../src/protocol/index.ts'
import { MarkdownText } from '../host/markdown-text.tsx'
import { blockSource } from './block-edit.ts'
import { BlockEditor } from './block-editor.tsx'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

const PARSER = new MarkdownIt({ html: false })

export interface TopBlock {
  readonly lineStart: number
  readonly lineEnd: number
}

/** 顶层块的行范围（1 起、闭区间），按文档顺序。 */
export function topLevelBlocks(text: string): readonly TopBlock[] {
  const blocks: TopBlock[] = []
  for (const token of PARSER.parse(text, {})) {
    if (token.level !== 0 || token.nesting === -1 || token.map === null) continue
    blocks.push({ lineStart: token.map[0] + 1, lineEnd: token.map[1] })
  }
  return blocks
}

export interface EditableDocumentProps {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
}

export function EditableDocument({ view, actions }: EditableDocumentProps): ReactElement {
  const { text, revision } = view.item
  const blocks = useMemo(() => topLevelBlocks(text), [text])
  const [editing, setEditing] = useState<TopBlock | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = (next: string, baseRevision: number): void => {
    if (actions === null) return
    setSaving(true)
    setError(null)
    actions.revise(baseRevision, next).then(
      () => {
        setSaving(false)
        setEditing(null)
      },
      (reason: unknown) => {
        setSaving(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  return (
    <div className="cwl-edit-doc cwl-work-item-md" data-testid="editable-document" aria-busy={saving}>
      {blocks.map((block) => {
        const key = `${block.lineStart}-${block.lineEnd}`
        if (editing !== null && editing.lineStart === block.lineStart && editing.lineEnd === block.lineEnd) {
          return (
            <div key={key} data-testid="edit-block-active">
              <BlockEditor
                text={text}
                revision={revision}
                lineStart={block.lineStart}
                lineEnd={block.lineEnd}
                onSave={save}
                onCancel={() => {
                  setEditing(null)
                  setError(null)
                }}
              />
              {error === null ? null : <p className="cwl-anno-error" role="alert">{error}</p>}
            </div>
          )
        }
        return (
          <div
            key={key}
            className="cwl-edit-block"
            role="button"
            tabIndex={actions === null ? -1 : 0}
            aria-label={`编辑第 ${block.lineStart}–${block.lineEnd} 行`}
            data-testid={`edit-block-${block.lineStart}`}
            data-disabled={editing !== null || actions === null ? 'true' : undefined}
            onClick={() => {
              if (editing === null && actions !== null) setEditing(block)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && editing === null && actions !== null) setEditing(block)
            }}
          >
            <MarkdownText text={blockSource(text, block.lineStart, block.lineEnd)} />
          </div>
        )
      })}
    </div>
  )
}
