/**
 * 块内编辑演示页（T-0031）：`?view=block-editor`。
 *
 * 固定一份 Markdown，先按空行切成顶层块；阅读态每块用宿主 MarkdownText 渲染，
 * 点某块后原位换成 BlockEditor。保存走 replaceBlock 整篇替换、版本 + 1；同一时刻只有一个编辑器。
 * 样式常量由本页挂上，Claude 接入时并进 styles.ts。
 */
import { useMemo, useState, type ReactElement } from 'react'
import { MarkdownText } from '../host/markdown-text.tsx'
import { BlockEditor } from '../panel/block-editor.tsx'
import { BLOCK_EDITOR_CSS } from '../panel/block-editor-styles.ts'
import { blockSource } from '../panel/block-edit.ts'

const DEMO_DOC = [
  '# 块内编辑演示',
  '',
  '这是一段可以点击的正文。点一个块进入编辑，按 Mod-Enter 保存，Escape 取消。',
  '',
  '## 能做什么',
  '',
  '- 行内格式：粗体、斜体、行内代码、链接',
  '- 行级格式：标题、无序 / 有序列表、引用',
  '- 保存后整篇替换，版本号 + 1',
  '',
  '## 数据',
  '',
  '```ts',
  'const blocks = splitBlocks(text)',
  'const first = blocks[0]',
  '```',
  '',
  '| 操作 | 快捷键 |',
  '| --- | --- |',
  '| 保存 | Mod-Enter |',
  '| 取消 | Escape |',
  '',
  '> 工具条只放 Markdown 能表达的格式。',
  '',
].join('\n')

interface TextBlock {
  readonly lineStart: number
  readonly lineEnd: number
}

/** 按空行切顶层块；块的行范围是 1 起、闭区间。演示文档里没有块内空行。 */
function splitBlocks(text: string): readonly TextBlock[] {
  const lines = text.split('\n')
  const contentLines = text.endsWith('\n') ? lines.length - 1 : lines.length
  const blocks: TextBlock[] = []
  let start = -1
  for (let index = 0; index < contentLines; index++) {
    const line = lines[index] ?? ''
    if (line.trim() === '') {
      if (start >= 0) {
        blocks.push({ lineStart: start + 1, lineEnd: index })
        start = -1
      }
    } else if (start < 0) {
      start = index
    }
  }
  if (start >= 0) blocks.push({ lineStart: start + 1, lineEnd: contentLines })
  return blocks
}

export function BlockEditorDemo(): ReactElement {
  const [text, setText] = useState(DEMO_DOC)
  const [revision, setRevision] = useState(1)
  const [editing, setEditing] = useState<TextBlock | null>(null)
  const blocks = useMemo(() => splitBlocks(text), [text])

  const enterBlock = (block: TextBlock): void => {
    // 同一时刻只编辑一个块：已有编辑器时点别的块不打断当前草稿。
    if (editing === null) setEditing(block)
  }

  return (
    <div className="cwk-root cwl-lab-block-page" data-testid="block-editor-demo">
      <style>{BLOCK_EDITOR_CSS}</style>
      <div className="cwl-lab-block-card">
        <header className="cwl-lab-block-head">
          <h1 className="cwl-lab-block-title">块内编辑演示</h1>
          <span className="cwl-lab-block-revision" data-testid="lab-revision">r{revision}</span>
        </header>
        <p className="cwl-lab-block-hint">
          点一个块进入编辑；Mod-Enter 保存，Escape 取消。保存后整篇替换、版本 + 1。
        </p>
        {blocks.map((block) => {
          const key = `${block.lineStart}-${block.lineEnd}`
          if (editing !== null && editing.lineStart === block.lineStart) {
            return (
              <BlockEditor
                key={key}
                text={text}
                revision={revision}
                lineStart={block.lineStart}
                lineEnd={block.lineEnd}
                onSave={(nextText, baseRevision) => {
                  if (baseRevision !== revision) return
                  setText(nextText)
                  setRevision(baseRevision + 1)
                  setEditing(null)
                }}
                onCancel={() => setEditing(null)}
              />
            )
          }
          return (
            <div
              key={key}
              className="cwl-lab-block"
              data-testid={`lab-block-${block.lineStart}`}
              data-source-line-start={block.lineStart}
              data-source-line-end={block.lineEnd}
              onClick={() => enterBlock(block)}
            >
              <MarkdownText text={blockSource(text, block.lineStart, block.lineEnd)} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
