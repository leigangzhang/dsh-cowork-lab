/**
 * 工作项阅读态（T-0030）：宿主右侧栏标签里的标题行 + Markdown 正文。
 *
 * 批注层与建议模式的界面由 Claude 在这个组件上叠：
 * - 正文容器带 `data-testid="work-item-body"`，也可以用 `bodyRef` 直接拿 DOM；
 * - `children` 渲染在正文容器内、Markdown 之后，作为批注层的挂载点。
 */
import type { ReactElement, ReactNode, Ref } from 'react'
import type { WorkItemView } from '../../../src/protocol/index.ts'
import { MarkdownText } from '../host/markdown-text.tsx'
import { Chip } from '../shared/ui/chip.tsx'

export interface WorkItemTabProps {
  readonly view: WorkItemView
  /** 正文容器，供批注层量选区。 */
  readonly bodyRef?: Ref<HTMLDivElement>
  /** 批注层等叠加元素；渲染在正文容器内、Markdown 之后。 */
  readonly children?: ReactNode
}

export function WorkItemTab({ view, bodyRef, children }: WorkItemTabProps): ReactElement {
  const pendingSuggestions = view.suggestions.filter((suggestion) => suggestion.status === 'open').length
  return (
    <section className="cwl-work-item" data-testid="work-item-tab">
      <header className="cwl-work-item-head">
        <h2 className="cwl-work-item-title" title={view.item.title} data-testid="work-item-title">
          {view.item.title}
        </h2>
        <div className="cwl-work-item-meta">
          <span className="cwl-work-item-path" data-testid="work-item-path">{view.item.path}</span>
          <Chip className="cwl-chip" tone="neutral" testId="work-item-revision">r{view.item.revision}</Chip>
          <span className="cwl-work-item-stat" data-testid="work-item-thread-count">
            {view.threads.length} 条批注
          </span>
          <span className="cwl-work-item-stat" data-testid="work-item-suggestion-count">
            {pendingSuggestions} 条待处理建议
          </span>
        </div>
      </header>
      <div className="cwl-work-item-body" data-testid="work-item-body" ref={bodyRef}>
        <MarkdownText text={view.item.text} className="cwl-work-item-md" />
        {children}
      </div>
    </section>
  )
}
