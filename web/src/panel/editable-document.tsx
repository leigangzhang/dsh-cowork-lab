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
  type Dispatch,
  type MutableRefObject,
  type ReactElement,
  type RefObject,
  type SetStateAction,
} from 'react'
import { relocateAnchor } from '../../../src/core/index.ts'
import type { AnnotationThread, Suggestion, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import { MarkdownText, type MarkdownHighlight } from '../host/markdown-text.tsx'
import { blockRange, layoutCards, type CardSlot } from './annotation-map.ts'
import { blockSource } from './block-edit.ts'
import { BlockEditor } from './block-editor.tsx'
import { AttachmentList } from './comment-attachments.tsx'
import { EditReplyBox } from './edit-reply-box.tsx'
import { formatClock } from './plan-view-data.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

const PARSER = new MarkdownIt({ html: false })
export const WIDE_MIN_PX = 1080
const CARD_GAP = 24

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
type ThreadCard = Extract<AsideCard, { readonly kind: 'thread' }>
type SuggestionCard = Extract<AsideCard, { readonly kind: 'suggestion' }>

interface BlockRange {
  readonly block: TopBlock
  readonly start: number
  readonly end: number
}

interface ThreadPlacement {
  readonly cards: AsideCard[]
  readonly resolved: AnnotationThread[]
  readonly stale: AnnotationThread[]
  readonly firstLine: number | null
}

/** 锚点偏移落在哪个顶层块（按文档顺序取第一个命中）。 */
function blockForOffset(ranges: readonly BlockRange[], offset: number): TopBlock | null {
  for (const entry of ranges) {
    if (offset >= entry.start && offset <= entry.end) return entry.block
  }
  return null
}

function addHighlight(map: Map<number, MarkdownHighlight[]>, lineStart: number, highlight: MarkdownHighlight): void {
  const list = map.get(lineStart)
  if (list === undefined) map.set(lineStart, [highlight])
  else list.push(highlight)
}

/** 放置未解决的批注：命中锚点进侧栏卡片并给所在块加高亮，脱离的进「已脱离」。 */
function locateThreads(
  threads: readonly AnnotationThread[],
  text: string,
  revision: number,
  ranges: readonly BlockRange[],
  addHl: (lineStart: number, highlight: MarkdownHighlight) => void,
): ThreadPlacement {
  const cards: AsideCard[] = []
  const resolved: AnnotationThread[] = []
  const stale: AnnotationThread[] = []
  let firstLine: number | null = null
  for (const thread of threads) {
    if (thread.resolved) {
      resolved.push(thread)
      continue
    }
    const hit = thread.anchorStatus === 'stale' || thread.anchor === null
      ? null
      : relocateAnchor(text, revision, thread.anchor)
    if (hit === null || hit.status === 'stale') {
      stale.push(thread)
      continue
    }
    cards.push({ id: thread.threadId, kind: 'thread', thread, start: hit.start, end: hit.end })
    const hitBlock = blockForOffset(ranges, hit.start)
    if (hitBlock === null) continue
    if (firstLine === null) firstLine = hitBlock.lineStart
    addHl(hitBlock.lineStart, { text: text.slice(hit.start, hit.end), className: 'cwl-edit-anno-mark' })
  }
  return { cards, resolved, stale, firstLine }
}

/** 放置待处理建议：命中锚点进侧栏卡片，单行替换给正文加删除/插入高亮。 */
function locateSuggestions(
  suggestions: readonly Suggestion[],
  text: string,
  revision: number,
  ranges: readonly BlockRange[],
  addHl: (lineStart: number, highlight: MarkdownHighlight) => void,
): AsideCard[] {
  const cards: AsideCard[] = []
  for (const suggestion of suggestions) {
    if (suggestion.status !== 'open') continue
    const hit = relocateAnchor(text, revision, suggestion.anchor)
    if (hit.status === 'stale') continue
    cards.push({ id: suggestion.suggestionId, kind: 'suggestion', suggestion, start: hit.start, end: hit.end })
    const hitBlock = blockForOffset(ranges, hit.start)
    if (hitBlock === null || suggestion.replacement.includes('\n')) continue
    addHl(hitBlock.lineStart, {
      text: text.slice(hit.start, hit.end),
      className: 'cwl-edit-sugg-del',
      replacement: suggestion.replacement,
      replacementClassName: 'cwl-edit-sugg-ins',
    })
  }
  return cards
}

/** 侧栏卡片、已解决/已脱离批注、正文高亮与第一条批注所在行。 */
function buildAsideData(
  view: WorkItemView,
  text: string,
  revision: number,
  blocks: readonly TopBlock[],
): {
  readonly cards: AsideCard[]
  readonly resolved: readonly AnnotationThread[]
  readonly stale: readonly AnnotationThread[]
  readonly blockHighlights: ReadonlyMap<number, MarkdownHighlight[]>
  readonly firstThreadLine: number | null
} {
  const ranges = blocks.map((block) => ({ block, ...blockRange(text, block.lineStart, block.lineEnd) }))
  const blockHighlights = new Map<number, MarkdownHighlight[]>()
  const addHl = (lineStart: number, highlight: MarkdownHighlight): void => addHighlight(blockHighlights, lineStart, highlight)
  const threads = locateThreads(view.threads, text, revision, ranges, addHl)
  const suggestions = locateSuggestions(view.suggestions, text, revision, ranges, addHl)
  return {
    cards: [...threads.cards, ...suggestions],
    resolved: threads.resolved,
    stale: threads.stale,
    blockHighlights,
    firstThreadLine: threads.firstLine,
  }
}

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

/** 文档块与目录标题。 */
function useDocumentBlocks(text: string): {
  readonly blocks: readonly TopBlock[]
  readonly headings: readonly HeadingItem[]
} {
  const blocks = useMemo(() => topLevelBlocks(text), [text])
  const headings = useMemo(() => extractHeadings(text, blocks), [text, blocks])
  return { blocks, headings }
}

/** 编辑态的全部本地状态。 */
function useDocumentUiState() {
  const [editing, setEditing] = useState<TopBlock | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedHeading, setSelectedHeading] = useState<number | null>(null)
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [showAllThreads, setShowAllThreads] = useState(false)
  const [busyCard, setBusyCard] = useState<string | null>(null)
  const [cardError, setCardError] = useState<string | null>(null)
  return {
    editing,
    setEditing,
    saving,
    setSaving,
    error,
    setError,
    selectedHeading,
    setSelectedHeading,
    activeCardId,
    setActiveCardId,
    showAllThreads,
    setShowAllThreads,
    busyCard,
    setBusyCard,
    cardError,
    setCardError,
  }
}

/** 工作区、纸张、侧栏的 ref 与宽度/卡片位置的测量状态。 */
function useDocumentLayout() {
  const workspaceRef = useRef<HTMLDivElement>(null)
  const paperRef = useRef<HTMLElement>(null)
  const asideListRef = useRef<HTMLDivElement>(null)
  const blockEls = useRef(new Map<number, HTMLElement>())
  const cardEls = useRef(new Map<string, HTMLElement>())
  const [width, setWidth] = useState(0)
  const [desiredTops, setDesiredTops] = useState<ReadonlyMap<string, number>>(new Map())
  const [cardHeights, setCardHeights] = useState<ReadonlyMap<string, number>>(new Map())

  useLayoutEffect(() => {
    const el = workspaceRef.current
    if (el === null) return undefined
    const measure = (): void => setWidth(el.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return {
    workspaceRef,
    paperRef,
    asideListRef,
    blockEls,
    cardEls,
    width,
    desiredTops,
    setDesiredTops,
    cardHeights,
    setCardHeights,
  }
}

/** 侧栏卡片数据、目录当前项与默认激活卡片。 */
function useAsideCards(
  view: WorkItemView,
  text: string,
  revision: number,
  blocks: readonly TopBlock[],
  headings: readonly HeadingItem[],
  selectedHeading: number | null,
  activeCardId: string | null,
): {
  readonly cards: readonly AsideCard[]
  readonly resolved: readonly AnnotationThread[]
  readonly stale: readonly AnnotationThread[]
  readonly blockHighlights: ReadonlyMap<number, MarkdownHighlight[]>
  readonly activeHeadingLine: number | null
  readonly effectiveActiveCard: string | null
} {
  // 计算侧栏批注与建议卡、已解决与已脱离计数
  const { cards, resolved, stale, blockHighlights, firstThreadLine } = useMemo(
    () => buildAsideData(view, text, revision, blocks),
    [view.threads, view.suggestions, text, revision, blocks],
  )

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

  return { cards, resolved, stale, blockHighlights, activeHeadingLine, effectiveActiveCard }
}

/** 测量每条批注/建议锚点所在块相对侧栏顶部的纵向位置，以及卡片高度。 */
function useAsideMeasurements(
  wide: boolean,
  showThreads: boolean,
  asideListRef: RefObject<HTMLDivElement>,
  blockEls: MutableRefObject<Map<number, HTMLElement>>,
  cardEls: MutableRefObject<Map<string, HTMLElement>>,
  cards: readonly AsideCard[],
  blocks: readonly TopBlock[],
  text: string,
  editing: TopBlock | null,
  width: number,
  setDesiredTops: Dispatch<SetStateAction<ReadonlyMap<string, number>>>,
  setCardHeights: Dispatch<SetStateAction<ReadonlyMap<string, number>>>,
): void {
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
    for (const [id, el] of cardEls.current) {
      next.set(id, el.offsetHeight)
      resizeRef.current ??= new ResizeObserver(() => setResized((value) => value + 1))
      resizeRef.current.observe(el)
    }
    setCardHeights((prev) => (
      prev.size === next.size && [...next].every(([id, h]) => prev.get(id) === h) ? prev : next
    ))
  })

  // 回复框里加了附件会让卡片变高，要重新量。
  const [, setResized] = useState(0)
  const resizeRef = useRef<ResizeObserver | null>(null)
}

/** 卡片排布与侧栏最小高度；激活卡片消失时清空选择。 */
function useAsideLayout(
  cards: readonly AsideCard[],
  desiredTops: ReadonlyMap<string, number>,
  cardHeights: ReadonlyMap<string, number>,
  effectiveActiveCard: string | null,
  activeCardId: string | null,
  setActiveCardId: Dispatch<SetStateAction<string | null>>,
): {
  readonly cardTops: ReadonlyMap<string, number>
  readonly asideMinHeight: number
} {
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

  return { cardTops, asideMinHeight }
}

interface EditTocProps {
  readonly wide: boolean
  readonly headings: readonly HeadingItem[]
  readonly activeHeadingLine: number | null
  readonly onJump: (lineStart: number) => void
}

function EditToc(props: EditTocProps): ReactElement | null {
  if (!props.wide || props.headings.length === 0) return null
  return (
    <nav className="cwl-edit-toc" aria-label="目录">
      <div className="cwl-edit-toc-title">目录</div>
      {props.headings.map((heading) => (
        <button
          key={heading.lineStart}
          type="button"
          className="cwl-edit-toc-item"
          data-level={heading.level}
          data-active={props.activeHeadingLine === heading.lineStart ? 'true' : undefined}
          onClick={() => props.onJump(heading.lineStart)}
        >
          {heading.title}
        </button>
      ))}
    </nav>
  )
}

interface EditBlockProps {
  readonly block: TopBlock
  readonly text: string
  readonly revision: number
  readonly editing: TopBlock | null
  readonly actions: WorkItemActions | null
  readonly error: string | null
  readonly blockHighlights: ReadonlyMap<number, MarkdownHighlight[]>
  readonly onSave: (nextText: string, baseRevision: number) => void
  readonly onCancelEdit: () => void
  readonly onBeginEdit: (block: TopBlock) => void
  readonly onRegister: (lineStart: number, el: HTMLElement | null) => void
  readonly onOpenPath?: (path: string) => void
}

/** 一个顶层块：编辑中显示 BlockEditor，否则显示渲染后的正文或 mermaid 预览。 */
function EditBlock(props: EditBlockProps): ReactElement {
  const { block } = props
  const editing = props.editing !== null && props.editing.lineStart === block.lineStart && props.editing.lineEnd === block.lineEnd
  const register = (el: HTMLDivElement | null): void => props.onRegister(block.lineStart, el)

  if (editing) {
    return (
      <div className="cwl-edit-block-active" data-testid="edit-block-active" ref={register}>
        <BlockEditor
          text={props.text}
          revision={props.revision}
          lineStart={block.lineStart}
          lineEnd={block.lineEnd}
          variant="inline"
          onSave={props.onSave}
          onCancel={props.onCancelEdit}
        />
        {props.error === null ? null : <p className="cwl-anno-error" role="alert">{props.error}</p>}
      </div>
    )
  }

  const source = blockSource(props.text, block.lineStart, block.lineEnd)
  const mermaidNodes = parseMermaidChain(source)
  const canEdit = props.editing === null && props.actions !== null
  return (
    <div
      className={mermaidNodes !== null ? 'cwl-edit-block cwl-edit-block-mermaid' : 'cwl-edit-block'}
      role="button"
      tabIndex={props.actions === null ? -1 : 0}
      aria-label={`编辑第 ${block.lineStart}–${block.lineEnd} 行`}
      data-testid={`edit-block-${block.lineStart}`}
      data-disabled={props.editing !== null || props.actions === null ? 'true' : undefined}
      ref={register}
      onClick={() => {
        if (canEdit) props.onBeginEdit(block)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && canEdit) props.onBeginEdit(block)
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
        <MarkdownText text={source} highlights={props.blockHighlights.get(block.lineStart)} onOpenPath={props.onOpenPath} />
      )}
    </div>
  )
}

interface EditPaperProps {
  readonly blocks: readonly TopBlock[]
  readonly text: string
  readonly revision: number
  readonly editing: TopBlock | null
  readonly saving: boolean
  readonly error: string | null
  readonly actions: WorkItemActions | null
  readonly blockHighlights: ReadonlyMap<number, MarkdownHighlight[]>
  readonly paperRef: RefObject<HTMLElement>
  readonly onSave: (nextText: string, baseRevision: number) => void
  readonly onCancelEdit: () => void
  readonly onBeginEdit: (block: TopBlock) => void
  readonly onRegister: (lineStart: number, el: HTMLElement | null) => void
  readonly onOpenPath?: (path: string) => void
}

/** 中间的白色纸张与按块渲染的编辑区。 */
function EditPaper(props: EditPaperProps): ReactElement {
  return (
    <div className="cwl-edit-stage">
      <article className="cwl-edit-paper" ref={props.paperRef}>
        <div className="cwl-edit-doc cwl-work-item-md" data-testid="editable-document" aria-busy={props.saving}>
          {props.blocks.map((block) => (
            <EditBlock
              key={`${block.lineStart}-${block.lineEnd}`}
              block={block}
              text={props.text}
              revision={props.revision}
              editing={props.editing}
              actions={props.actions}
              error={props.error}
              blockHighlights={props.blockHighlights}
              onSave={props.onSave}
              onCancelEdit={props.onCancelEdit}
              onBeginEdit={props.onBeginEdit}
              onRegister={props.onRegister}
              onOpenPath={props.onOpenPath}
            />
          ))}
        </div>
      </article>
    </div>
  )
}

interface EditThreadCardProps {
  readonly card: ThreadCard
  readonly active: boolean
  readonly top: number
  readonly topicName: string | null
  readonly utcOffsetMinutes: number
  readonly actions: WorkItemActions | null
  readonly busyCard: string | null
  readonly onActivate: (id: string) => void
  readonly onRegister: (id: string, el: HTMLElement | null) => void
  readonly onCardAction: (cardId: string, fn: () => Promise<unknown>) => void
}

function EditThreadCard(props: EditThreadCardProps): ReactElement {
  const { thread } = props.card
  const first = thread.comments[0]
  const rest = thread.comments.slice(1)
  const actions = props.actions
  return (
    <div
      className="cwl-edit-card"
      data-active={props.active ? 'true' : undefined}
      style={{ top: props.top }}
      ref={(el) => props.onRegister(props.card.id, el)}
      onClick={() => props.onActivate(props.card.id)}
    >
      {first !== undefined ? (
        <>
          <div className="cwl-edit-card-who">
            <span className="cwl-edit-avatar" data-author={first.author}>{authorBadge(first.author)}</span>
            <span className="cwl-edit-card-author">{authorLabel(first.author, props.topicName)}</span>
            <span className="cwl-edit-card-time">{formatClock(first.createdAt, props.utcOffsetMinutes)}</span>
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
                disabled={actions === null || props.busyCard !== null}
                title="解决此批注"
                onClick={(event) => {
                  event.stopPropagation()
                  if (actions !== null) props.onCardAction(props.card.id, () => actions.resolveThread(thread.threadId, true))
                }}
              >
                ✓
              </button>
            </span>
          </div>
          <div className="cwl-edit-card-body">{first.body}<AttachmentList items={first.attachments} /></div>
        </>
      ) : null}
      {rest.map((comment) => (
        <div key={comment.commentId} className="cwl-edit-card-reply">
          <div className="cwl-edit-card-who cwl-edit-card-who-sep">
            <span className="cwl-edit-avatar" data-author={comment.author}>{authorBadge(comment.author)}</span>
            <span className="cwl-edit-card-author">{authorLabel(comment.author, props.topicName)}</span>
            <span className="cwl-edit-card-time">{formatClock(comment.createdAt, props.utcOffsetMinutes)}</span>
          </div>
          <div className="cwl-edit-card-body">{comment.body}<AttachmentList items={comment.attachments} /></div>
        </div>
      ))}
      <EditReplyBox
        disabled={actions === null || props.busyCard !== null}
        onSend={(body, attachments, done) => {
          if (actions !== null) props.onCardAction(thread.threadId, () => actions.reply(thread.threadId, body, attachments).then(done))
        }}
      />
    </div>
  )
}

interface EditSuggestionCardProps {
  readonly card: SuggestionCard
  readonly active: boolean
  readonly top: number
  readonly topicName: string | null
  readonly utcOffsetMinutes: number
  readonly actions: WorkItemActions | null
  readonly busyCard: string | null
  readonly onActivate: (id: string) => void
  readonly onRegister: (id: string, el: HTMLElement | null) => void
  readonly onCardAction: (cardId: string, fn: () => Promise<unknown>) => void
}

function EditSuggestionCard(props: EditSuggestionCardProps): ReactElement {
  const { suggestion } = props.card
  const actions = props.actions
  return (
    <div
      className="cwl-edit-card"
      data-active={props.active ? 'true' : undefined}
      style={{ top: props.top }}
      ref={(el) => props.onRegister(props.card.id, el)}
      onClick={() => props.onActivate(props.card.id)}
    >
      <div className="cwl-edit-card-who">
        <span className="cwl-edit-avatar" data-author={suggestion.author}>{authorBadge(suggestion.author)}</span>
        <span className="cwl-edit-card-author">{authorLabel(suggestion.author, props.topicName)} · 建议</span>
        <span className="cwl-edit-card-time">{formatClock(suggestion.createdAt, props.utcOffsetMinutes)}</span>
      </div>
      <div className="cwl-edit-card-body">
        {suggestion.rationale ?? `改为「${suggestion.replacement}」`}
      </div>
      <div className="cwl-edit-card-actions">
        <button
          type="button"
          className="cwl-edit-card-btn cwl-edit-card-btn-secondary"
          disabled={actions === null || props.busyCard !== null}
          onClick={(event) => {
            event.stopPropagation()
            if (actions !== null) props.onCardAction(props.card.id, () => actions.resolveSuggestion(suggestion.suggestionId, false))
          }}
        >
          拒绝
        </button>
        <button
          type="button"
          className="cwl-edit-card-btn cwl-edit-card-btn-primary"
          disabled={actions === null || props.busyCard !== null}
          onClick={(event) => {
            event.stopPropagation()
            if (actions !== null) props.onCardAction(props.card.id, () => actions.resolveSuggestion(suggestion.suggestionId, true))
          }}
        >
          接受
        </button>
      </div>
    </div>
  )
}

interface EditArchiveProps {
  readonly resolved: readonly AnnotationThread[]
  readonly stale: readonly AnnotationThread[]
  readonly showAllThreads: boolean
}

function EditArchive(props: EditArchiveProps): ReactElement | null {
  if (!props.showAllThreads || (props.resolved.length === 0 && props.stale.length === 0)) return null
  return (
    <div className="cwl-edit-aside-archive">
      {[...props.resolved, ...props.stale].map((thread) => (
        <div key={thread.threadId} className="cwl-edit-archive-row">
          <span className="cwl-edit-archive-tag">{thread.resolved ? '已解决' : '已脱离'}</span>
          <span className="cwl-edit-archive-text">{thread.comments[0]?.body ?? ''}</span>
        </div>
      ))}
    </div>
  )
}

interface EditAsideFooterProps {
  readonly resolved: readonly AnnotationThread[]
  readonly stale: readonly AnnotationThread[]
  readonly onToggleAll: () => void
}

function EditAsideFooter(props: EditAsideFooterProps): ReactElement {
  return (
    <div className="cwl-edit-aside-foot">
      <span>已解决 {props.resolved.length} · 已脱离 {props.stale.length}</span>
      <button
        type="button"
        className="cwl-edit-aside-all"
        onClick={props.onToggleAll}
      >
        全部批注
      </button>
    </div>
  )
}

interface EditAsideProps {
  readonly wide: boolean
  readonly showThreads: boolean
  readonly asideListRef: RefObject<HTMLDivElement>
  readonly asideMinHeight: number
  readonly cards: readonly AsideCard[]
  readonly effectiveActiveCard: string | null
  readonly cardTops: ReadonlyMap<string, number>
  readonly topicName: string | null
  readonly utcOffsetMinutes: number
  readonly actions: WorkItemActions | null
  readonly busyCard: string | null
  readonly cardError: string | null
  readonly resolved: readonly AnnotationThread[]
  readonly stale: readonly AnnotationThread[]
  readonly showAllThreads: boolean
  readonly onToggleAll: () => void
  readonly onActivate: (id: string) => void
  readonly onRegister: (id: string, el: HTMLElement | null) => void
  readonly onCardAction: (cardId: string, fn: () => Promise<unknown>) => void
}

/** 右侧批注/建议栏：卡片、错误、归档与页脚。 */
function EditAside(props: EditAsideProps): ReactElement | null {
  if (!props.wide || !props.showThreads) return null
  return (
    <aside className="cwl-edit-aside" aria-label="批注">
      <div className="cwl-edit-aside-list" ref={props.asideListRef} style={{ minHeight: props.asideMinHeight }}>
        {props.cards.map((card) => {
          const active = props.effectiveActiveCard === card.id
          const top = props.cardTops.get(card.id) ?? 0
          if (card.kind === 'thread') {
            return (
              <EditThreadCard
                key={card.id}
                card={card}
                active={active}
                top={top}
                topicName={props.topicName}
                utcOffsetMinutes={props.utcOffsetMinutes}
                actions={props.actions}
                busyCard={props.busyCard}
                onActivate={props.onActivate}
                onRegister={props.onRegister}
                onCardAction={props.onCardAction}
              />
            )
          }
          return (
            <EditSuggestionCard
              key={card.id}
              card={card}
              active={active}
              top={top}
              topicName={props.topicName}
              utcOffsetMinutes={props.utcOffsetMinutes}
              actions={props.actions}
              busyCard={props.busyCard}
              onActivate={props.onActivate}
              onRegister={props.onRegister}
              onCardAction={props.onCardAction}
            />
          )
        })}
      </div>
      {props.cardError === null ? null : <p className="cwl-anno-error" role="alert">{props.cardError}</p>}
      <EditArchive resolved={props.resolved} stale={props.stale} showAllThreads={props.showAllThreads} />
      <EditAsideFooter resolved={props.resolved} stale={props.stale} onToggleAll={props.onToggleAll} />
    </aside>
  )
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
  const { blocks, headings } = useDocumentBlocks(text)
  const ui = useDocumentUiState()
  const layout = useDocumentLayout()
  const wide = layout.width === 0 || layout.width >= WIDE_MIN_PX
  const aside = useAsideCards(view, text, revision, blocks, headings, ui.selectedHeading, ui.activeCardId)
  useAsideMeasurements(
    wide,
    showThreads,
    layout.asideListRef,
    layout.blockEls,
    layout.cardEls,
    aside.cards,
    blocks,
    text,
    ui.editing,
    layout.width,
    layout.setDesiredTops,
    layout.setCardHeights,
  )
  const { cardTops, asideMinHeight } = useAsideLayout(
    aside.cards,
    layout.desiredTops,
    layout.cardHeights,
    aside.effectiveActiveCard,
    ui.activeCardId,
    ui.setActiveCardId,
  )

  const save = (next: string, baseRevision: number): void => {
    if (actions === null) return
    ui.setSaving(true)
    ui.setError(null)
    actions.revise(baseRevision, next).then(
      () => {
        ui.setSaving(false)
        ui.setEditing(null)
      },
      (reason: unknown) => {
        ui.setSaving(false)
        ui.setError(workItemErrorText(reason))
      },
    )
  }

  const runCardAction = (cardId: string, fn: () => Promise<unknown>): void => {
    if (actions === null || ui.busyCard !== null) return
    ui.setBusyCard(cardId)
    ui.setCardError(null)
    fn().then(
      () => ui.setBusyCard(null),
      (reason: unknown) => {
        ui.setBusyCard(null)
        ui.setCardError(workItemErrorText(reason))
      },
    )
  }

  const jumpToHeading = (lineStart: number): void => {
    ui.setSelectedHeading(lineStart)
    const el = layout.blockEls.current.get(lineStart)
    if (el !== undefined && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const registerBlock = (lineStart: number, el: HTMLElement | null): void => {
    if (el === null) layout.blockEls.current.delete(lineStart)
    else layout.blockEls.current.set(lineStart, el)
  }

  const registerCard = (id: string, el: HTMLElement | null): void => {
    if (el === null) layout.cardEls.current.delete(id)
    else layout.cardEls.current.set(id, el)
  }

  const cancelEdit = (): void => {
    ui.setEditing(null)
    ui.setError(null)
  }

  const beginEdit = (block: TopBlock): void => {
    if (ui.editing === null && actions !== null) ui.setEditing(block)
  }

  return (
    <div
      className="cwl-edit-workspace"
      ref={layout.workspaceRef}
      data-layout={wide ? 'wide' : 'narrow'}
    >
      <EditToc
        wide={wide}
        headings={headings}
        activeHeadingLine={aside.activeHeadingLine}
        onJump={jumpToHeading}
      />
      <EditPaper
        blocks={blocks}
        text={text}
        revision={revision}
        editing={ui.editing}
        saving={ui.saving}
        error={ui.error}
        actions={actions}
        blockHighlights={aside.blockHighlights}
        paperRef={layout.paperRef}
        onSave={save}
        onCancelEdit={cancelEdit}
        onBeginEdit={beginEdit}
        onRegister={registerBlock}
        onOpenPath={onOpenPath}
      />
      <EditAside
        wide={wide}
        showThreads={showThreads}
        asideListRef={layout.asideListRef}
        asideMinHeight={asideMinHeight}
        cards={aside.cards}
        effectiveActiveCard={aside.effectiveActiveCard}
        cardTops={cardTops}
        topicName={topicName}
        utcOffsetMinutes={utcOffsetMinutes}
        actions={actions}
        busyCard={ui.busyCard}
        cardError={ui.cardError}
        resolved={aside.resolved}
        stale={aside.stale}
        showAllThreads={ui.showAllThreads}
        onToggleAll={() => ui.setShowAllThreads((value) => !value)}
        onActivate={ui.setActiveCardId}
        onRegister={registerCard}
        onCardAction={runCardAction}
      />
    </div>
  )
}
