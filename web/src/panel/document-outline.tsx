/**
 * 文档目录（阅读态正文左侧）：默认宽处展开、窄处收起；开关在工作项标签头「阅读」左边。
 * 条目来自核心的 markdownOutline；点击滚到正文里同序号的标题。
 */
import type { ReactElement, RefObject } from 'react'
import type { OutlineEntry } from '../../../src/protocol/index.ts'

export interface DocumentOutlineProps {
  readonly entries: readonly OutlineEntry[]
  /** 够宽时用宽一些的列。 */
  readonly docked: boolean
  readonly docRef: RefObject<HTMLDivElement>
}

export function DocumentOutline({ entries, docked, docRef }: DocumentOutlineProps): ReactElement {
  const top = Math.min(...entries.map((entry) => entry.level))

  const jump = (index: number): void => {
    const heading = docRef.current?.querySelectorAll('.cwl-md :is(h1, h2, h3, h4, h5, h6)')[index]
    const scroller = heading?.closest('.cwl-work-item-body')
    if (heading === undefined || !(scroller instanceof HTMLElement)) return
    scroller.scrollTo({ top: scroller.scrollTop + heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12 })
  }

  return (
    <nav className="cwl-toc" aria-label="文档目录" data-testid="document-outline" data-docked={docked || undefined}>
      <div className="cwl-toc-sticky">
        <ul className="cwl-toc-list">
          {entries.map((entry, index) => (
            <li key={entry.slug}>
              <button
                type="button"
                className="cwl-toc-item"
                style={{ paddingLeft: 8 + (entry.level - top) * 12 }}
                title={entry.text}
                onClick={() => jump(index)}
              >
                {entry.text}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  )
}
