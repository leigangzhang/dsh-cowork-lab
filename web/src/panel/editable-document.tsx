/**
 * 工作项编辑态（P4 Claude 接入 T-0031 BlockEditor；对齐设计稿 WorkItemDoc）：
 * - 三栏工作区：左目录（宽屏自动显示，按 Markdown 标题提取）+ 中白纸文档（700px 居中，按顶层块就地编辑）+ 右批注/建议栏（对齐锚点所在块，支持回复、解决、接受/拒绝建议）。
 * - 窄屏自动收起目录与侧栏，保证编辑区可读、无溢出。
 * - 顶层块取 markdown-it 顶层 token 的行范围，代码块里的空行不会把块切开。
 */
import MarkdownIt from 'markdown-it'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import { relocateAnchor } from '../../../src/core/index.ts'
import type { AnnotationThread, Suggestion, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import { MarkdownText, type MarkdownHighlight } from '../host/markdown-text.tsx'
import { blockRange, layoutCards, type CardSlot } from './annotation-map.ts'
import { blockSource } from './block-edit.ts'
import { BlockEditor } from './block-editor.tsx'
import { formatClock } from './plan-view-data.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

const PARSER = new MarkdownIt({ html: false })
const WIDE_MIN_PX = 1080
const CARD_GAP = 16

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

interface HeadingItem {
  readonly lineStart: number
  readonly level: number
  readonly title: string
}

function extractHeadings(text: string, blocks: readonly TopBlock[]): readonly HeadingItem[] {
  const items: HeadingItem[] = []
  for (const block of blocks) {
    const src = blockSource(text, block.lineStart, block.lineEnd).trim()
    const match = /^(#{1,3})\s+(.+)$/.exec(src)
    if (match === null) continue
    items.push({
      lineStart: block.lineStart,
      level: match[1]!.length,
      title: match[2]!.trim(),
    })
  }
  return items
}

/** 解析 ```mermaid 围栏块里的简单节点链（用于编辑态内联预览卡）。 */
function parseMermaidChain(source: string): readonly string[] | null {
  const match = /^```mermaid\s*\n([\s\S]*?)\n```$/.exec(source.trim())
  if (match === null) return null
  const body = match[1] ?? ''
  const lines = body.split('\n').map((line) => line.trim()).filter((line) => line !== '' && !/^(flowchart|graph)\b/i.test(line))
  const first = lines[0]
  if (first === undefined) return []
  return first.split(/\s*-->\s*/).map((part) => part.replace(/^[^[\]()]+\[([^\]]+)\]$/, '$1').trim()).filter(Boolean)
}

type AsideCard =
  | { readonly id: string; readonly kind: 'thread'; readonly thread: AnnotationThread; readonly start: number; readonly end: number }
  | { readonly id: string; readonly kind: 'suggestion'; readonly suggestion: Suggestion; readonly start: number; readonly end: number }

function authorLabel(author: WorkItemAuthor, topicName: string | null): string {
  if (author === 'user') return '你'
  if (author === 'master') return '主控'
  return topicName ?? '主题'
}

function authorBadge(author: WorkItemAuthor): string {
  if (author === 'user') return '你'
  if (author === 'master') return '主'
  return '题'
}

export interface EditableDocumentProps {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes?: number
  readonly showThreads?: boolean
  readonly topicName?: string | null
  readonly onOpenPath?: (path: string) => void
}

export function EditableDocument({
  view,
  actions,
  utcOffsetMinutes = 0,
  showThreads = true,
  topicName = null,
  onOpenPath,
}: EditableDocumentProps): ReactElement {
  const { text, revision } = view.item
  const blocks = useMemo(() => topLevelBlocks(text), [text])
  const headings = useMemo(() => extractHeadings(text, blocks), [text, blocks])
  const [editing, setEditing] = useState<TopBlock | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedHeading, setSelectedHeading] = useState<number | null>(null)
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [showAllThreads, setShowAllThreads] = useState(false)
  const [replyDrafts, setReplyDrafts] = useState<Readonly<Record<string, string>>>({})
  const [busyCard, setBusyCard] = useState<string | null>(null)
  const [cardError, setCardError] = useState<string | null>(null)

  const workspaceRef = useRef<HTMLDivElement>(null)
  const paperRef = useRef<HTMLElement>(null)
  const asideListRef = useRef<HTMLDivElement>(null)
  const blockEls = useRef(new Map<number, HTMLElement>())
  const cardEls = useRef(new Map<string, HTMLElement>())
  const [width, setWidth] = useState(0)
  const [desiredTops, setDesiredTops] = useState<ReadonlyMap<string, number>>(new Map())
  const [cardHeights, setCardHeights] = useState<ReadonlyMap<string, number>>(new Map())

  const wide = width === 0 || width >= WIDE_MIN_PX

  useLayoutEffect(() => {
    const el = workspaceRef.current
    if (el === null) return undefined
    const measure = (): void => setWidth(el.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 计算侧栏批注与建议卡、已解决与已脱离计数
  const { cards, resolved, stale, blockHighlights, firstThreadLine } = useMemo(() => {
    const placed: AsideCard[] = []
    const done: AnnotationThread[] = []
    const lost: AnnotationThread[] = []
    const ranges = blocks.map((block) => ({ block, ...blockRange(text, block.lineStart, block.lineEnd) }))
    const hlByBlock = new Map<number, MarkdownHighlight[]>()
    const addHl = (lineStart: number, hl: MarkdownHighlight): void => {
      const list = hlByBlock.get(lineStart)
      if (list === undefined) hlByBlock.set(lineStart, [hl])
      else list.push(hl)
    }
    const blockForOffset = (offset: number): TopBlock | null => {
      for (const entry of ranges) {
        if (offset >= entry.start && offset <= entry.end) return entry.block
      }
      return null
    }
    let firstLine: number | null = null
    for (const thread of view.threads) {
      if (thread.resolved) {
        done.push(thread)
        continue
      }
      const hit = thread.anchorStatus === 'stale' || thread.anchor === null
        ? null
        : relocateAnchor(text, revision, thread.anchor)
      if (hit === null || hit.status === 'stale') {
        lost.push(thread)
        continue
      }
      placed.push({ id: thread.threadId, kind: 'thread', thread, start: hit.start, end: hit.end })
      const hitBlock = blockForOffset(hit.start)
      if (hitBlock !== null) {
        if (firstLine === null) firstLine = hitBlock.lineStart
        addHl(hitBlock.lineStart, { text: text.slice(hit.start, hit.end), className: 'cwl-edit-anno-mark' })
      }
    }
    for (const suggestion of view.suggestions) {
      if (suggestion.status !== 'open') continue
      const hit = relocateAnchor(text, revision, suggestion.anchor)
      if (hit.status === 'stale') continue
      placed.push({ id: suggestion.suggestionId, kind: 'suggestion', suggestion, start: hit.start, end: hit.end })
      const hitBlock = blockForOffset(hit.start)
      if (hitBlock !== null && !suggestion.replacement.includes('\n')) {
        addHl(hitBlock.lineStart, {
          text: text.slice(hit.start, hit.end),
          className: 'cwl-edit-sugg-del',
          replacement: suggestion.replacement,
          replacementClassName: 'cwl-edit-sugg-ins',
        })
      }
    }
    return { cards: placed, resolved: done, stale: lost, blockHighlights: hlByBlock, firstThreadLine: firstLine }
  }, [view.threads, view.suggestions, text, revision, blocks])

  // 默认高亮目录里包含第一条批注的章节，否则高亮第一个标题
  const activeHeadingLine = useMemo(() => {
    if (selectedHeading !== null && headings.some((h) => h.lineStart === selectedHeading)) return selectedHeading
    if (firstThreadLine !== null) {
      let current: number | null = null
      for (const h of headings) {
        if (h.lineStart <= firstThreadLine) current = h.lineStart
      }
      if (current !== null) return current
    }
    return headings[0]?.lineStart ?? null
  }, [selectedHeading, headings, firstThreadLine])

  // 默认激活第一条批注卡
  const effectiveActiveCard = useMemo(() => {
    if (activeCardId !== null && cards.some((card) => card.id === activeCardId)) return activeCardId
    return cards.find((card) => card.kind === 'thread')?.id ?? cards[0]?.id ?? null
  }, [activeCardId, cards])

  // 测量每条批注/建议锚点所在块相对侧栏顶部的纵向位置
  useLayoutEffect(() => {
    if (!wide || !showThreads) return
    const asideEl = asideListRef.current
    if (asideEl === null) return
    const asideTop = asideEl.getBoundingClientRect().top
    const ranges = blocks.map((block) => ({ block, ...blockRange(text, block.lineStart, block.lineEnd) }))
    const next = new Map<string, number>()
    for (const card of cards) {
      const hit = ranges.find((entry) => card.start >= entry.start && card.start <= entry.end)
      const blockEl = hit === undefined ? undefined : blockEls.current.get(hit.block.lineStart)
      if (blockEl !== undefined) {
        const markEl = card.kind === 'thread'
          ? blockEl.querySelector('.cwl-edit-anno-mark')
          : blockEl.querySelector('.cwl-edit-sugg-del')
        const targetEl = markEl ?? blockEl
        next.set(card.id, Math.max(0, Math.round(targetEl.getBoundingClientRect().top - asideTop)))
      }
    }
    setDesiredTops((prev) => {
      if (prev.size === next.size && [...next].every(([id, top]) => Math.abs((prev.get(id) ?? -999) - top) < 1)) {
        return prev
      }
      return next
    })
  }, [wide, showThreads, cards, blocks, text, editing, width])

  useLayoutEffect(() => {
    if (!wide || !showThreads) return
    const next = new Map<string, number>()
    for (const [id, el] of cardEls.current) next.set(id, el.offsetHeight)
    setCardHeights((prev) => (
      prev.size === next.size && [...next].every(([id, h]) => prev.get(id) === h) ? prev : next
    ))
  })

  const cardTops = useMemo(() => {
    const slots: CardSlot[] = cards.map((card) => ({
      id: card.id,
      desired: desiredTops.get(card.id) ?? 0,
      height: cardHeights.get(card.id) ?? 120,
    }))
    return layoutCards(slots, effectiveActiveCard, CARD_GAP)
  }, [cards, desiredTops, cardHeights, effectiveActiveCard])

  const asideMinHeight = useMemo(() => {
    let bottom = 0
    for (const [id, top] of cardTops) bottom = Math.max(bottom, top + (cardHeights.get(id) ?? 120))
    return bottom
  }, [cardTops, cardHeights])

  useEffect(() => {
    if (activeCardId !== null && !cards.some((card) => card.id === activeCardId)) setActiveCardId(null)
  }, [cards, activeCardId])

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

  const runCardAction = (cardId: string, fn: () => Promise<unknown>): void => {
    if (actions === null || busyCard !== null) return
    setBusyCard(cardId)
    setCardError(null)
    fn().then(
      () => setBusyCard(null),
      (reason: unknown) => {
        setBusyCard(null)
        setCardError(workItemErrorText(reason))
      },
    )
  }

  const submitReply = (threadId: string): void => {
    const body = (replyDrafts[threadId] ?? '').trim()
    if (actions === null || body === '') return
    runCardAction(threadId, () => actions.reply(threadId, body).then(() => {
      setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }))
    }))
  }

  const onReplyKeyDown = (threadId: string, event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitReply(threadId)
    }
  }

  const jumpToHeading = (lineStart: number): void => {
    setSelectedHeading(lineStart)
    const el = blockEls.current.get(lineStart)
    if (el !== undefined && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div
      className="cwl-edit-workspace"
      ref={workspaceRef}
      data-layout={wide ? 'wide' : 'narrow'}
    >
      {wide && headings.length > 0 ? (
        <nav className="cwl-edit-toc" aria-label="目录">
          <div className="cwl-edit-toc-title">目录</div>
          {headings.map((heading) => (
            <button
              key={heading.lineStart}
              type="button"
              className="cwl-edit-toc-item"
              data-level={heading.level}
              data-active={activeHeadingLine === heading.lineStart ? 'true' : undefined}
              onClick={() => jumpToHeading(heading.lineStart)}
            >
              {heading.title}
            </button>
          ))}
        </nav>
      ) : null}

      <div className="cwl-edit-stage">
        <article className="cwl-edit-paper" ref={paperRef}>
          <div className="cwl-edit-doc cwl-work-item-md" data-testid="editable-document" aria-busy={saving}>
            {blocks.map((block) => {
              const key = `${block.lineStart}-${block.lineEnd}`
              const source = blockSource(text, block.lineStart, block.lineEnd)
              if (editing !== null && editing.lineStart === block.lineStart && editing.lineEnd === block.lineEnd) {
                return (
                  <div
                    key={key}
                    className="cwl-edit-block-active"
                    data-testid="edit-block-active"
                    ref={(el) => {
                      if (el === null) blockEls.current.delete(block.lineStart)
                      else blockEls.current.set(block.lineStart, el)
                    }}
                  >
                    <BlockEditor
                      text={text}
                      revision={revision}
                      lineStart={block.lineStart}
                      lineEnd={block.lineEnd}
                      variant="inline"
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
              const mermaidNodes = parseMermaidChain(source)
              const highlights = blockHighlights.get(block.lineStart)
              return (
                <div
                  key={key}
                  className={mermaidNodes !== null ? 'cwl-edit-block cwl-edit-block-mermaid' : 'cwl-edit-block'}
                  role="button"
                  tabIndex={actions === null ? -1 : 0}
                  aria-label={`编辑第 ${block.lineStart}–${block.lineEnd} 行`}
                  data-testid={`edit-block-${block.lineStart}`}
                  data-disabled={editing !== null || actions === null ? 'true' : undefined}
                  ref={(el) => {
                    if (el === null) blockEls.current.delete(block.lineStart)
                    else blockEls.current.set(block.lineStart, el)
                  }}
                  onClick={() => {
                    if (editing === null && actions !== null) setEditing(block)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && editing === null && actions !== null) setEditing(block)
                  }}
                >
                  {mermaidNodes !== null ? (
                    <div className="cwl-edit-mermaid">
                      {mermaidNodes.map((label, idx) => (
                        <span key={`${label}-${idx}`} className="cwl-edit-mermaid-step">
                          {idx > 0 ? <span className="cwl-edit-mermaid-arrow" aria-hidden="true">→</span> : null}
                          <span className="cwl-edit-mermaid-node">{label}</span>
                        </span>
                      ))}
                      <span className="cwl-edit-mermaid-hint">Mermaid · 点击编辑源码</span>
                    </div>
                  ) : (
                    <MarkdownText text={source} highlights={highlights} onOpenPath={onOpenPath} />
                  )}
                </div>
              )
            })}
          </div>
        </article>
      </div>

      {wide && showThreads ? (
        <aside className="cwl-edit-aside" aria-label="批注">
          <div className="cwl-edit-aside-list" ref={asideListRef} style={{ minHeight: asideMinHeight }}>
            {cards.map((card) => {
              const active = effectiveActiveCard === card.id
              const top = cardTops.get(card.id) ?? 0
              if (card.kind === 'thread') {
                const { thread } = card
                const first = thread.comments[0]
                const rest = thread.comments.slice(1)
                return (
                  <div
                    key={card.id}
                    className="cwl-edit-card"
                    data-active={active ? 'true' : undefined}
                    style={{ top }}
                    ref={(el) => {
                      if (el === null) cardEls.current.delete(card.id)
                      else cardEls.current.set(card.id, el)
                    }}
                    onClick={() => setActiveCardId(card.id)}
                  >
                    {first !== undefined ? (
                      <>
                        <div className="cwl-edit-card-who">
                          <span className="cwl-edit-avatar" data-author={first.author}>{authorBadge(first.author)}</span>
                          <span className="cwl-edit-card-author">{authorLabel(first.author, topicName)}</span>
                          <span className="cwl-edit-card-time">{formatClock(first.createdAt, utcOffsetMinutes)}</span>
                          <span className="cwl-edit-card-tools">
                            <button
                              type="button"
                              className="cwl-edit-card-icon"
                              aria-label="表情回应"
                              disabled
                              title="表情回应暂未接入协议"
                            >
                              ☺
                            </button>
                            <button
                              type="button"
                              className="cwl-edit-card-icon"
                              aria-label="解决"
                              disabled={actions === null || busyCard !== null}
                              title="解决此批注"
                              onClick={(event) => {
                                event.stopPropagation()
                                if (actions !== null) runCardAction(card.id, () => actions.resolveThread(thread.threadId, true))
                              }}
                            >
                              ✓
                            </button>
                          </span>
                        </div>
                        <div className="cwl-edit-card-body">{first.body}</div>
                      </>
                    ) : null}
                    {rest.map((comment) => (
                      <div key={comment.commentId} className="cwl-edit-card-reply">
                        <div className="cwl-edit-card-who cwl-edit-card-who-sep">
                          <span className="cwl-edit-avatar" data-author={comment.author}>{authorBadge(comment.author)}</span>
                          <span className="cwl-edit-card-author">{authorLabel(comment.author, topicName)}</span>
                          <span className="cwl-edit-card-time">{formatClock(comment.createdAt, utcOffsetMinutes)}</span>
                        </div>
                        <div className="cwl-edit-card-body">{comment.body}</div>
                      </div>
                    ))}
                    <input
                      type="text"
                      className="cwl-edit-reply-input"
                      placeholder="让主题修改，或回复…"
                      aria-label="回复批注"
                      disabled={actions === null || busyCard !== null}
                      value={replyDrafts[thread.threadId] ?? ''}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => setReplyDrafts((prev) => ({ ...prev, [thread.threadId]: event.target.value }))}
                      onKeyDown={(event) => onReplyKeyDown(thread.threadId, event)}
                    />
                  </div>
                )
              }
              const { suggestion } = card
              return (
                <div
                  key={card.id}
                  className="cwl-edit-card"
                  data-active={active ? 'true' : undefined}
                  style={{ top }}
                  ref={(el) => {
                    if (el === null) cardEls.current.delete(card.id)
                    else cardEls.current.set(card.id, el)
                  }}
                  onClick={() => setActiveCardId(card.id)}
                >
                  <div className="cwl-edit-card-who">
                    <span className="cwl-edit-avatar" data-author={suggestion.author}>{authorBadge(suggestion.author)}</span>
                    <span className="cwl-edit-card-author">{authorLabel(suggestion.author, topicName)} · 建议</span>
                    <span className="cwl-edit-card-time">{formatClock(suggestion.createdAt, utcOffsetMinutes)}</span>
                  </div>
                  <div className="cwl-edit-card-body">
                    {suggestion.rationale ?? `改为「${suggestion.replacement}」`}
                  </div>
                  <div className="cwl-edit-card-actions">
                    <button
                      type="button"
                      className="cwl-edit-card-btn cwl-edit-card-btn-secondary"
                      disabled={actions === null || busyCard !== null}
                      onClick={(event) => {
                        event.stopPropagation()
                        if (actions !== null) runCardAction(card.id, () => actions.resolveSuggestion(suggestion.suggestionId, false))
                      }}
                    >
                      拒绝
                    </button>
                    <button
                      type="button"
                      className="cwl-edit-card-btn cwl-edit-card-btn-primary"
                      disabled={actions === null || busyCard !== null}
                      onClick={(event) => {
                        event.stopPropagation()
                        if (actions !== null) runCardAction(card.id, () => actions.resolveSuggestion(suggestion.suggestionId, true))
                      }}
                    >
                      接受
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
          {cardError === null ? null : <p className="cwl-anno-error" role="alert">{cardError}</p>}
          {showAllThreads && (resolved.length > 0 || stale.length > 0) ? (
            <div className="cwl-edit-aside-archive">
              {[...resolved, ...stale].map((thread) => (
                <div key={thread.threadId} className="cwl-edit-archive-row">
                  <span className="cwl-edit-archive-tag">{thread.resolved ? '已解决' : '已脱离'}</span>
                  <span className="cwl-edit-archive-text">{thread.comments[0]?.body ?? ''}</span>
                </div>
              ))}
            </div>
          ) : null}
          <div className="cwl-edit-aside-foot">
            <span>已解决 {resolved.length} · 已脱离 {stale.length}</span>
            <button
              type="button"
              className="cwl-edit-aside-all"
              onClick={() => setShowAllThreads((v) => !v)}
            >
              全部批注
            </button>
          </div>
        </aside>
      ) : null}
    </div>
  )
}
