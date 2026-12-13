/**
 * 文档目录（阅读态正文左侧）：默认宽处展开、窄处收起；收起时只是正文左上角的一个「目录」按钮。
 * 条目来自核心的 markdownOutline；点击滚到正文里同序号的标题。
 */
import type { ReactElement, RefObject } from 'react'
import type { OutlineEntry } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'

export interface DocumentOutlineProps {
  readonly entries: readonly OutlineEntry[]
  readonly open: boolean
  /** 够宽时占一列，否则盖在正文上。 */
  readonly docked: boolean
  readonly docRef: RefObject<HTMLDivElement>
  readonly onToggle: () => void
}

export function DocumentOutline({ entries, open, docked, docRef, onToggle }: DocumentOutlineProps): ReactElement {
  const top = Math.min(...entries.map((entry) => entry.level))

  const jump = (index: number): void => {
    const heading = docRef.current?.querySelectorAll('.cwl-md :is(h1, h2, h3, h4, h5, h6)')[index]
    const scroller = heading?.closest('.cwl-work-item-body')
    if (heading === undefined || !(scroller instanceof HTMLElement)) return
    scroller.scrollTo({ top: scroller.scrollTop + heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12 })
    if (!docked) onToggle()
  }

  return (
    <nav className="cwl-toc" aria-label="文档目录" data-testid="document-outline" data-open={open || undefined} data-docked={docked || undefined}>
      <div className="cwl-toc-sticky">
        <Button variant="ghost" className="cwl-btn cwl-toc-toggle" testId="outline-toggle" ariaExpanded={open} onClick={onToggle}>
          {open ? '收起目录' : '目录'}
        </Button>
        {open ? (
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
        ) : null}
      </div>
    </nav>
  )
}
