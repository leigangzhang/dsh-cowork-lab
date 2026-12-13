/**
 * 批注层（P4，Claude）：叠在宿主 MarkdownText 阅读态上。
 *
 * - 精确文字高亮：批注、建议、正在写的选区都用 CSS Custom Highlight 画在宿主渲染的文字上，不改宿主 DOM。
 * - 贴边批注卡：正文右侧一栏，卡片对齐锚点所在行；当前卡对齐自己的锚点，其余上收下推（layoutCards）。
 *   正文栏太窄（< RAIL_BELOW）时卡片栏收成一条标记轨，当前卡浮在锚点下方。
 * - 选中工具条：在正文里选中文字后出现「批注」「建议修改」。
 * - 批注卡里的「让主题修改」把批注排队投给主题会话（建议模式）；主题的建议出现在对应批注卡里，接受 / 拒绝。
 * - 找不到原文的批注（stale）和已解决的批注收在正文下方。
 * - P7（按设计稿把「修订」并进阅读）：待处理建议直接画在正文上——被替换的原文红色删除线（::highlight），替换文字是贴在
 *   原文最后一行片段上方的绿色小标（不改宿主 DOM，所以不挤开后文；有待处理建议时正文行距加大，给小标留位置）；卡片栏顶部一张「建议 N 处」汇总卡：「逐处查看」依次聚焦
 *   每条建议的卡片，「全部接受」按顺序逐条接受（被前一条挤掉的报错，留着手动处理）。
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import type { AnnotationThread, Suggestion, TextAnchor, WorkItemAuthor, WorkItemView, CommentAttachmentInput } from '../../../src/protocol/index.ts'
import { anchorFromRange, relocateAnchor } from '../../../src/core/index.ts'
import { MarkdownText } from '../host/markdown-text.tsx'
import { markdownOutline } from '../../../src/core/markdown-tools.ts'
import { DocumentOutline } from './document-outline.tsx'
import { createPortal } from 'react-dom'
import { Button } from '../shared/ui/button.tsx'
import { AttachmentList, AttachmentTray, useAttachments } from './comment-attachments.tsx'
import { CommentInput } from './comment-input.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { layoutCards, type CardSlot } from './annotation-map.ts'
import { collectBlocks, pointToSource, rangeToSource, setHighlight, sourceToRanges, type LeafBlock } from './annotation-dom.ts'
import { formatClock } from './plan-view-data.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

/** 正文栏宽度低于这个值时卡片栏收成标记轨。 */
export const RAIL_BELOW = 440
const CARD_GAP = 8
/** 设计稿的批注卡顶比锚点文字行的顶高 3.34px（卡描边对齐单元格内边距，不是文字行）。 */
const CARD_TOP_OFFSET = 3.34
const DRAFT_ID = 'draft'
const SUMMARY_ID = 'suggestion-summary'

const AUTHOR_LABEL: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '主题', master: '主控' }

export const HIGHLIGHTS = {
  thread: 'cwl-anno',
  active: 'cwl-anno-active',
  suggestion: 'cwl-anno-sugg',
} as const

interface Draft {
  readonly kind: 'comment' | 'suggest'
  readonly start: number
  readonly end: number
}

interface ToolbarState {
  readonly x: number
  readonly y: number
  readonly start: number
  readonly end: number
}

type Item =
  | { readonly id: string; readonly kind: 'thread'; readonly thread: AnnotationThread; readonly linked: readonly Suggestion[]; readonly start: number; readonly end: number }
  | { readonly id: string; readonly kind: 'suggestion'; readonly suggestion: Suggestion; readonly start: number; readonly end: number }
  | { readonly id: string; readonly kind: 'draft'; readonly draft: Draft; readonly start: number; readonly end: number }

interface AnchorBox {
  readonly top: number
  readonly bottom: number
}

/** 写进正文 DOM 的建议预览：行内替换 / 整块新增。 */
interface InlinePreview {
  readonly ins: HTMLElement
  readonly prefix: Text
  readonly suffix: Text | null
  /** 插入前文本节点的值；React 改过原文时不再把后缀并回去。 */
  readonly prefixValue: string
}

interface SuggestionPreview {
  readonly kind: 'inline' | 'block'
  /** 实际写进正文的文字（整块新增只取冒号后面的新内容）。 */
  readonly text: string
  /** 原文是否要画成被替换（红色删除线）。插入式的建议不标原文。 */
  readonly markAnchor: boolean
}

/**
 * 建议的展示方式：
 * - 原文 + 空行 + 新增：整块新增，落到锚点所在块下方，不标原文；
 * - 其余：行内替换，原文画删除线、替换文字接在后面（与修订视图的预览一致）。
 */
function suggestionPreview(suggestion: Suggestion): SuggestionPreview | null {
  const replacement = suggestion.replacement
  if (replacement === '') return null
  const quote = suggestion.anchor.quote
  if (replacement.startsWith(quote)) {
    const rest = replacement.slice(quote.length)
    if (/^\s*\n\s*\n/.test(rest)) {
      const text = rest.trim()
      return text === '' ? null : { kind: 'block', text, markAnchor: false }
    }
  }
  return { kind: 'inline', text: replacement, markAnchor: true }
}

/** 在锚点末尾插一个行内 <ins>；必要时拆开文本节点，清理时再并回去。 */
function insertInlinePreview(
  range: Range,
  id: string,
  text: string,
  sink: InlinePreview[],
): void {
  const owner = range.startContainer.ownerDocument
  if (owner === null) return
  const end = range.endContainer
  if (end.nodeType !== Node.TEXT_NODE) return
  const prefix = end as Text
  const endOffset = range.endOffset
  if (endOffset <= 0) return
  const parent = prefix.parentNode
  if (parent === null) return
  const length = prefix.length
  const suffix = endOffset < length ? prefix.splitText(endOffset) : null
  // splitText 之后 prefix 的值才是要并回去的那一段；用它判断 React 有没有改过原文。
  const prefixValue = prefix.nodeValue ?? ''
  const ins = owner.createElement('ins')
  ins.className = 'cwl-anno-ins-inline'
  ins.setAttribute('data-testid', `suggestion-inline-${id}`)
  ins.textContent = text
  parent.insertBefore(ins, suffix ?? prefix.nextSibling)
  sink.push({ ins, prefix, suffix, prefixValue })
}

/** 在锚点所在顶层块（表格落到整个 table）后面插一块绿色新增内容。 */
function insertBlockPreview(
  root: Element,
  range: Range,
  id: string,
  text: string,
  sink: HTMLElement[],
): void {
  const owner = range.startContainer.ownerDocument
  if (owner === null) return
  const start = range.startContainer
  let top: HTMLElement | null = start instanceof HTMLElement ? start : start.parentElement
  while (top !== null && top.parentElement !== root) top = top.parentElement
  if (top === null || top.parentElement !== root) return
  const block = owner.createElement('div')
  block.className = 'cwl-anno-ins-block'
  block.setAttribute('data-testid', `suggestion-block-${id}`)
  block.textContent = text
  root.insertBefore(block, top.nextSibling)
  sink.push(block)
}

const sameBoxes = (left: ReadonlyMap<string, AnchorBox>, right: ReadonlyMap<string, AnchorBox>): boolean =>
  left.size === right.size &&
  [...left].every(([id, box]) => {
    const other = right.get(id)
    return other !== undefined && Math.abs(other.top - box.top) < 0.5 && Math.abs(other.bottom - box.bottom) < 0.5
  })

export interface AnnotatedDocumentProps {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
  /** 正文里图稿链接的打开方式；不接时链接走普通跳转。 */
  readonly onOpenPath?: (path: string) => void
  /** 标签头的「批注」开关：关掉时不显示批注栏（高亮保留）。 */
  readonly showThreads?: boolean
  /** 批注栏关着时从选区新建批注，要先打开批注栏。 */
  readonly onShowThreads?: () => void
  /** 标签头里放「目录」开关的位置。 */
  readonly outlineSlot?: HTMLElement | null
}

export function AnnotatedDocument({ view, actions, utcOffsetMinutes, onOpenPath, showThreads = true, onShowThreads, outlineSlot = null }: AnnotatedDocumentProps): ReactElement {
  const { item } = view
  const gridRef = useRef<HTMLDivElement>(null)
  const docRef = useRef<HTMLDivElement>(null)
  const blocksRef = useRef<readonly LeafBlock[]>([])
  const cardEls = useRef(new Map<string, HTMLElement>())
  const [width, setWidth] = useState(0)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [toolbar, setToolbar] = useState<ToolbarState | null>(null)
  const [boxes, setBoxes] = useState<ReadonlyMap<string, AnchorBox>>(new Map())
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(new Map())
  const [showResolved, setShowResolved] = useState(false)
  const rail = width > 0 && width < RAIL_BELOW
  const rootRef = useRef<HTMLDivElement>(null)
  const [rootWidth, setRootWidth] = useState(0)
  const [outlineOpen, setOutlineOpen] = useState<boolean | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const outline = useMemo(() => markdownOutline(item.text), [item.text])

  // ---- 数据：可定位的卡片、失效与已解决的批注 ----
  const { items, stale, resolved } = useMemo(() => {
    const placed: Item[] = []
    const lost: AnnotationThread[] = []
    const done: AnnotationThread[] = []
    const locate = (anchor: TextAnchor): { start: number; end: number } | null => {
      const hit = relocateAnchor(item.text, item.revision, anchor)
      return hit.status === 'stale' ? null : { start: hit.start, end: hit.end }
    }
    for (const thread of view.threads) {
      if (thread.resolved) {
        done.push(thread)
        continue
      }
      const at = thread.anchorStatus === 'stale' || thread.anchor === null ? null : locate(thread.anchor)
      if (at === null) {
        lost.push(thread)
        continue
      }
      const linked = view.suggestions.filter((suggestion) => suggestion.threadId === thread.threadId)
      placed.push({ id: thread.threadId, kind: 'thread', thread, linked, ...at })
    }
    for (const suggestion of view.suggestions) {
      if (suggestion.threadId !== null || suggestion.status !== 'open') continue
      const at = locate(suggestion.anchor)
      if (at !== null) placed.push({ id: suggestion.suggestionId, kind: 'suggestion', suggestion, ...at })
    }
    if (draft !== null) placed.push({ id: DRAFT_ID, kind: 'draft', draft, start: draft.start, end: draft.end })
    return { items: placed, stale: lost, resolved: done }
  }, [view, item.text, item.revision, draft])

  // 待处理建议（独立的和挂在批注下的），按原文位置排序；cardId 是承载它的卡片（没有卡时是自己，用来滚动定位）。
  const openSuggestions = useMemo(() => {
    const list: Array<{ readonly suggestion: Suggestion; readonly cardId: string; readonly start: number; readonly end: number }> = []
    const seen = new Set<string>()
    for (const entry of items) {
      if (entry.kind === 'suggestion') {
        list.push({ suggestion: entry.suggestion, cardId: entry.id, start: entry.start, end: entry.end })
        seen.add(entry.suggestion.suggestionId)
      }
      if (entry.kind === 'thread') {
        for (const suggestion of entry.linked) {
          if (suggestion.status !== 'open') continue
          const hit = relocateAnchor(item.text, item.revision, suggestion.anchor)
          if (hit.status !== 'stale') {
            list.push({ suggestion, cardId: entry.id, start: hit.start, end: hit.end })
            seen.add(suggestion.suggestionId)
          }
        }
      }
    }
    for (const suggestion of view.suggestions) {
      if (suggestion.threadId !== null || suggestion.status !== 'open' || seen.has(suggestion.suggestionId)) continue
      const hit = relocateAnchor(item.text, item.revision, suggestion.anchor)
      if (hit.status !== 'stale') list.push({ suggestion, cardId: suggestion.suggestionId, start: hit.start, end: hit.end })
    }
    return list.sort((left, right) => left.start - right.start || left.end - right.end)
  }, [items, item.text, item.revision, view.suggestions])
  const previewsRef = useRef<{ inline: InlinePreview[]; blocks: HTMLElement[] }>({ inline: [], blocks: [] })
  const [stepIndex, setStepIndex] = useState(-1)
  const [acceptAll, setAcceptAll] = useState<{ readonly busy: boolean; readonly failed: number }>({ busy: false, failed: 0 })

  const focusId = draft !== null ? DRAFT_ID : activeId
  // 当前卡被处理掉（解决、接受）后清空。
  useEffect(() => {
    if (activeId !== null && !items.some((entry) => entry.id === activeId) && !openSuggestions.some((entry) => entry.cardId === activeId)) {
      setActiveId(null)
    }
  }, [items, openSuggestions, activeId])

  // 建议预览直接写进宿主渲染的 DOM：行内替换接在原文后面、整块新增落在锚点所在块下方。
  // 只增不改：拆开的文本节点在清理时并回去（React 改过原文时就不并，避免重复）。
  const clearPreviews = useCallback((): void => {
    for (const preview of [...previewsRef.current.inline].reverse()) {
      preview.ins.remove()
      if (preview.suffix !== null && preview.suffix.isConnected) {
        if (preview.prefix.isConnected && preview.prefix.nodeValue === preview.prefixValue) {
          preview.prefix.appendData(preview.suffix.data)
        }
        preview.suffix.remove()
      }
    }
    for (const block of previewsRef.current.blocks) block.remove()
    previewsRef.current = { inline: [], blocks: [] }
  }, [])

  // ---- 宽度 ----
  useLayoutEffect(() => {
    const grid = gridRef.current
    if (grid === null) return undefined
    const measure = (): void => {
      setWidth(grid.getBoundingClientRect().width)
      setRootWidth(rootRef.current?.getBoundingClientRect().width ?? 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    if (rootRef.current !== null) observer.observe(rootRef.current)
    return () => observer.disconnect()
  }, [])

  // ---- 锚点位置与高亮 ----
  useLayoutEffect(() => {
    const grid = gridRef.current
    const doc = docRef.current
    if (grid === null || doc === null) return
    clearPreviews()
    const blocks = collectBlocks(doc, item.text)
    blocksRef.current = blocks
    const suggestionRanges: Range[] = []
    const suggestionRangesById = new Map<string, readonly Range[]>()

    // 先算建议的预览并写进 DOM：行内替换会改变后面文字的换行，卡片位置要等它插完再量。
    const mdRoot = doc.querySelector('.cwl-md') ?? doc
    for (const entry of openSuggestions) {
      const ranges = sourceToRanges(blocks, entry.start, entry.end)
      suggestionRangesById.set(entry.suggestion.suggestionId, ranges)
      const preview = suggestionPreview(entry.suggestion)
      if (preview === null) continue
      if (preview.kind === 'block') {
        const last = ranges[ranges.length - 1]
        if (last === undefined) continue
        insertBlockPreview(mdRoot, last, entry.suggestion.suggestionId, preview.text, previewsRef.current.blocks)
        continue
      }
      if (preview.markAnchor) suggestionRanges.push(...ranges)
      const last = ranges[ranges.length - 1]
      if (last === undefined) continue
      insertInlinePreview(last, entry.suggestion.suggestionId, preview.text, previewsRef.current.inline)
    }

    const origin = grid.getBoundingClientRect().top
    const next = new Map<string, AnchorBox>()
    const threadRanges: Range[] = []
    const activeRanges: Range[] = []
    for (const entry of items) {
      const ranges = sourceToRanges(blocks, entry.start, entry.end)
      const first = ranges[0]
      const last = ranges[ranges.length - 1]
      if (first === undefined || last === undefined) continue
      next.set(entry.id, { top: first.getBoundingClientRect().top - origin - CARD_TOP_OFFSET, bottom: last.getBoundingClientRect().bottom - origin })
      if (entry.id === focusId) activeRanges.push(...ranges)
      else if (entry.kind === 'thread') threadRanges.push(...ranges)
    }
    for (const entry of openSuggestions) {
      // 挂在批注下的建议由批注卡承载，不再单独高亮；独立建议没有卡片时才在这里补当前高亮。
      if (entry.suggestion.threadId !== null || entry.cardId !== focusId) continue
      if (items.some((item) => item.id === entry.suggestion.suggestionId)) continue
      const ranges = suggestionRangesById.get(entry.suggestion.suggestionId)
      if (ranges !== undefined && ranges.length > 0) activeRanges.push(...ranges)
    }
    // 插过预览后文本节点被拆开，重收一遍给后面的选区 / 点击定位用。
    blocksRef.current = collectBlocks(doc, item.text)
    setHighlight(HIGHLIGHTS.thread, threadRanges)
    setHighlight(HIGHLIGHTS.active, activeRanges)
    setHighlight(HIGHLIGHTS.suggestion, suggestionRanges)
    setBoxes((previous) => (sameBoxes(previous, next) ? previous : next))
  }, [items, openSuggestions, item.text, item.revision, focusId, width, clearPreviews])

  useEffect(
    () => () => {
      clearPreviews()
      for (const name of Object.values(HIGHLIGHTS)) setHighlight(name, [])
    },
    [clearPreviews],
  )

  // ---- 卡片高度 ----
  useLayoutEffect(() => {
    const next = new Map<string, number>()
    for (const [id, el] of cardEls.current) next.set(id, el.offsetHeight)
    setHeights((previous) =>
      previous.size === next.size && [...next].every(([id, height]) => previous.get(id) === height) ? previous : next,
    )
  })

  const hasSummary = openSuggestions.length > 0
  const tops = useMemo(() => {
    const slots: CardSlot[] = []
    for (const entry of items) {
      const box = boxes.get(entry.id)
      if (box === undefined) continue
      slots.push({ id: entry.id, desired: box.top, height: heights.get(entry.id) ?? 64 })
    }
    if (!hasSummary) return layoutCards(slots, focusId, CARD_GAP)
    const firstPass = layoutCards(slots, focusId, CARD_GAP)
    // 设计稿的汇总卡跟在批注卡下面（间距 60），不贴着建议锚点；没有批注卡时退回最后一条建议下方。
    let below = 0
    for (const entry of items) {
      if (entry.kind !== 'thread') continue
      const top = firstPass.get(entry.id)
      if (top !== undefined) below = Math.max(below, top + (heights.get(entry.id) ?? 64))
    }
    if (below === 0) {
      for (const entry of openSuggestions) below = Math.max(below, boxes.get(entry.cardId)?.bottom ?? 0)
    }
    slots.push({ id: SUMMARY_ID, desired: below + (below === 0 ? CARD_GAP : 70), height: heights.get(SUMMARY_ID) ?? 114 })
    return layoutCards(slots, focusId, CARD_GAP)
  }, [items, boxes, heights, focusId, hasSummary, openSuggestions])

  const gutterHeight = useMemo(() => {
    let bottom = 0
    for (const [id, top] of tops) bottom = Math.max(bottom, top + (heights.get(id) ?? 64))
    return bottom
  }, [tops, heights])

  // 卡片里的附件清单、缩略图会让卡片自己变高，要重新排位。
  const [, setResized] = useState(0)
  const resizeRef = useRef<ResizeObserver | null>(null)
  const cardRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el === null) cardEls.current.delete(id)
      else {
        cardEls.current.set(id, el)
        resizeRef.current ??= new ResizeObserver(() => setResized((value) => value + 1))
        resizeRef.current.observe(el)
      }
    },
    [],
  )

  // ---- 选区与点击 ----
  const readSelection = (): void => {
    const grid = gridRef.current
    const doc = docRef.current
    const selection = window.getSelection()
    if (grid === null || doc === null || selection === null || selection.isCollapsed || selection.rangeCount === 0) {
      setToolbar(null)
      return
    }
    const range = selection.getRangeAt(0)
    if (!doc.contains(range.commonAncestorContainer)) {
      setToolbar(null)
      return
    }
    const source = rangeToSource(blocksRef.current, range, item.text)
    if (source === null) {
      setToolbar(null)
      return
    }
    const rect = range.getBoundingClientRect()
    const origin = grid.getBoundingClientRect()
    setToolbar({ x: rect.left - origin.left + rect.width / 2, y: rect.top - origin.top, ...source })
  }

  const onDocClick = (event: { clientX: number; clientY: number }): void => {
    const selection = window.getSelection()
    if (selection !== null && !selection.isCollapsed) return
    const at = pointToSource(blocksRef.current, event.clientX, event.clientY)
    if (at === null) {
      setActiveId(null)
      return
    }
    const hit = items
      .filter((entry) => entry.kind !== 'draft' && entry.start <= at && at < entry.end)
      .sort((left, right) => left.end - left.start - (right.end - right.start))[0]
    setActiveId(hit?.id ?? null)
  }

  const startDraft = (kind: Draft['kind']): void => {
    if (toolbar === null) return
    onShowThreads?.()
    setDraft({ kind, start: toolbar.start, end: toolbar.end })
    setToolbar(null)
    setActiveId(null)
    window.getSelection()?.removeAllRanges()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    if (draft !== null) setDraft(null)
    else if (toolbar !== null) setToolbar(null)
    else setActiveId(null)
  }

  // ---- 建议汇总（P7）----
  const stepSuggestion = (): void => {
    if (openSuggestions.length === 0) return
    const next = (stepIndex + 1) % openSuggestions.length
    setStepIndex(next)
    const target = openSuggestions[next]
    if (target === undefined) return
    setActiveId(target.cardId)
    const box = boxes.get(target.cardId)
    const grid = gridRef.current
    const scroller = grid?.closest('.cwl-work-item-body')
    if (!(scroller instanceof HTMLElement)) return
    if (box !== undefined) {
      scroller.scrollTo({ top: Math.max(0, box.top - 48) })
      return
    }
    const ranges = sourceToRanges(blocksRef.current, target.start, target.end)
    const rect = ranges[0]?.getBoundingClientRect()
    if (rect !== undefined) scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + rect.top - scroller.getBoundingClientRect().top - 80) })
  }

  const acceptAllSuggestions = (): void => {
    if (actions === null || acceptAll.busy) return
    const ids = openSuggestions.map((entry) => entry.suggestion.suggestionId)
    setAcceptAll({ busy: true, failed: 0 })
    void (async () => {
      let failed = 0
      for (const id of ids) {
        try {
          await actions.resolveSuggestion(id, true)
        } catch {
          failed += 1
        }
      }
      setAcceptAll({ busy: false, failed })
      setStepIndex(-1)
    })()
  }

  const summary = openSuggestions.length === 0 ? null : (
    <section
      className="cwl-anno-summary"
      data-testid="suggestion-summary"
      data-kind="summary"
      aria-label="待处理建议"
      ref={rail ? undefined : cardRef(SUMMARY_ID)}
      style={rail ? undefined : { top: tops.get(SUMMARY_ID) ?? 0 }}
    >
      <p className="cwl-anno-summary-head">
        <Avatar author={openSuggestions[0]?.suggestion.author ?? 'topic'} />
        <span className="cwl-anno-author">建议 {openSuggestions.length} 处</span>
      </p>
      <p className="cwl-anno-summary-text">{summaryText(openSuggestions)}</p>
      {acceptAll.failed > 0 ? (
        <p className="cwl-anno-error" role="alert" data-testid="suggestion-accept-all-error">
          {acceptAll.failed} 处没能接受（和前面的修改重叠），请逐处处理。
        </p>
      ) : null}
      <div className="cwl-anno-actions">
        <Button variant="secondary" className="cwl-btn" testId="suggestion-step" onClick={stepSuggestion}>
          逐处查看
        </Button>
        <Button
          variant="primary"
          className="cwl-btn"
          testId="suggestion-accept-all"
          disabled={actions === null || acceptAll.busy}
          onClick={acceptAllSuggestions}
        >
          全部接受
        </Button>
      </div>
    </section>
  )

  // ---- 卡片 ----
  const renderCard = (entry: Item, floating: boolean): ReactElement => {
    const active = entry.id === focusId
    const common = {
      key: entry.id,
      active,
      floating,
      cardRef: floating ? undefined : cardRef(entry.id),
      top: floating ? undefined : tops.get(entry.id),
      onActivate: () => setActiveId(entry.id),
    }
    if (entry.kind === 'draft') {
      return (
        <DraftCard
          {...common}
          draft={entry.draft}
          quote={item.text.slice(entry.start, entry.end)}
          actions={actions}
          onCancel={() => setDraft(null)}
          onSubmit={async (text, attachments) => {
            if (actions === null) return
            const anchor = anchorFromRange(item.text, entry.start, entry.end, item.revision)
            if (entry.draft.kind === 'comment') {
              const { threadId } = await actions.addAnnotation(anchor, text, attachments)
              setDraft(null)
              setActiveId(threadId)
            } else {
              const { suggestionId } = await actions.propose(anchor, text, null)
              setDraft(null)
              setActiveId(suggestionId)
            }
          }}
        />
      )
    }
    if (entry.kind === 'suggestion') {
      return <SuggestionCard {...common} suggestion={entry.suggestion} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
    }
    return (
      <ThreadCard
        {...common}
        thread={entry.thread}
        linked={entry.linked}
        actions={actions}
        utcOffsetMinutes={utcOffsetMinutes}
      />
    )
  }

  const focused = items.find((entry) => entry.id === focusId)
  const focusedBox = focused === undefined ? undefined : boxes.get(focused.id)

  /** 找不到原文和已解决的批注：收在批注栏末尾（窄处在标记轨的弹层里），不再放到正文下方。 */
  const hasArchive = stale.length > 0 || resolved.length > 0
  const archive = hasArchive ? (
    <>
      {stale.length > 0 ? (
        <section className="cwl-anno-list" data-testid="annotation-stale" aria-label="找不到原文的批注">
          <h3 className="cwl-anno-list-title">找不到原文的批注（{stale.length}）</h3>
          {stale.map((thread) => (
            <ThreadCard
              key={thread.threadId}
              thread={thread}
              linked={view.suggestions.filter((suggestion) => suggestion.threadId === thread.threadId)}
              actions={actions}
              utcOffsetMinutes={utcOffsetMinutes}
              active={activeId === thread.threadId}
              floating={false}
              onActivate={() => setActiveId(thread.threadId)}
            />
          ))}
        </section>
      ) : null}
      {resolved.length > 0 ? (
        <section className="cwl-anno-list" data-testid="annotation-resolved" aria-label="已解决的批注">
          <Button
            variant="ghost"
            className="cwl-btn cwl-anno-list-toggle"
            testId="annotation-resolved-toggle"
            ariaExpanded={showResolved}
            onClick={() => setShowResolved((value) => !value)}
          >
            {showResolved ? '收起' : '显示'}已解决的批注（{resolved.length}）
          </Button>
          {showResolved
            ? resolved.map((thread) => (
                <ThreadCard
                  key={thread.threadId}
                  thread={thread}
                  linked={view.suggestions.filter((suggestion) => suggestion.threadId === thread.threadId)}
                  actions={actions}
                  utcOffsetMinutes={utcOffsetMinutes}
                  active={activeId === thread.threadId}
                  floating={false}
                  onActivate={() => setActiveId(thread.threadId)}
                />
              ))
            : null}
        </section>
      ) : null}
    </>
  ) : null
  const layout = !showThreads ? 'off' : rail ? 'rail' : 'gutter'
  const docked = rootWidth >= 820
  const tocOpen = outlineOpen ?? rootWidth >= 1100
  const hasOutline = outline.length > 1

  return (
    <div className="cwl-anno" data-testid="annotated-document" data-layout={layout} data-outline={hasOutline || undefined} ref={rootRef} onKeyDown={onKeyDown}>
      {layout === 'rail' ? summary : null}
      <div className="cwl-anno-wrap">
      {hasOutline && outlineSlot !== null
        ? createPortal(
            <Button
              variant="secondary"
              className="cwl-btn cwl-work-item-threads"
              testId="outline-toggle"
              ariaExpanded={tocOpen}
              ariaPressed={tocOpen}
              onClick={() => setOutlineOpen(!tocOpen)}
            >
              目录
            </Button>,
            outlineSlot,
          )
        : null}
      {hasOutline && tocOpen ? <DocumentOutline entries={outline} docked={docked} docRef={docRef} /> : null}
      <div className="cwl-anno-grid" ref={gridRef}>
        <div
          className="cwl-anno-doc"
          ref={docRef}
          data-testid="annotated-doc"
          data-suggestions={openSuggestions.length > 0 ? 'true' : undefined}
          onMouseUp={readSelection}
          onKeyUp={readSelection}
          onClick={onDocClick}
        >
          <MarkdownText text={item.text} className="cwl-work-item-md" onOpenPath={onOpenPath} />
        </div>

        {!showThreads ? null : rail ? (
          <div className="cwl-anno-rail" data-testid="annotation-rail">
            {hasArchive ? (
              <Button
                variant="ghost"
                className="cwl-anno-marker"
                testId="annotation-archive-marker"
                ariaLabel="已解决和找不到原文的批注"
                ariaPressed={archiveOpen}
                onClick={() => setArchiveOpen((value) => !value)}
              >
                …
              </Button>
            ) : null}
            {items.map((entry) => {
              const box = boxes.get(entry.id)
              if (box === undefined || entry.kind === 'draft') return null
              const count = entry.kind === 'thread' ? entry.thread.comments.length : 1
              return (
                <div key={entry.id} className="cwl-anno-marker-slot" style={{ top: box.top }}>
                  <Button
                    variant="ghost"
                    className="cwl-anno-marker"
                    testId={`annotation-marker-${entry.id}`}
                    ariaLabel={entry.kind === 'thread' ? `批注，${count} 条评论` : '主题建议'}
                    ariaPressed={entry.id === focusId}
                    data={{ 'data-kind': entry.kind }}
                    onClick={() => setActiveId(entry.id === activeId ? null : entry.id)}
                  >
                    {entry.kind === 'thread' ? count : '改'}
                  </Button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="cwl-anno-gutter" data-testid="annotation-gutter" style={{ minHeight: gutterHeight }}>
            {summary}
            {items.map((entry) => renderCard(entry, false))}
            {hasArchive ? (
              <div className="cwl-anno-archive" style={{ marginTop: gutterHeight }}>{archive}</div>
            ) : null}
          </div>
        )}

        {showThreads && rail && archiveOpen && hasArchive ? (
          <div className="cwl-anno-float cwl-anno-archive-float">{archive}</div>
        ) : null}

        {showThreads && rail && focused !== undefined && focusedBox !== undefined ? (
          <div className="cwl-anno-float" style={{ top: focusedBox.bottom + 6 }}>
            {renderCard(focused, true)}
          </div>
        ) : null}

        {toolbar !== null && actions !== null ? (
          <div
            className="cwl-anno-toolbar"
            role="toolbar"
            aria-label="选中文字"
            data-testid="selection-toolbar"
            style={{ left: toolbar.x, top: toolbar.y }}
            onMouseDown={(event) => event.preventDefault()}
          >
            <Button variant="ghost" className="cwl-btn" testId="selection-comment" onClick={() => startDraft('comment')}>
              批注
            </Button>
            <Button variant="ghost" className="cwl-btn" testId="selection-suggest" onClick={() => startDraft('suggest')}>
              建议修改
            </Button>
          </div>
        ) : null}
      </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 卡片
// ---------------------------------------------------------------------------

interface CardFrameProps {
  readonly active: boolean
  readonly floating: boolean
  readonly cardRef?: ((el: HTMLElement | null) => void) | undefined
  readonly top?: number | undefined
  readonly onActivate: () => void
}

function useBusy(): [busy: boolean, error: string | null, run: (task: () => Promise<unknown>) => void] {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  useEffect(() => () => {
    alive.current = false
  }, [])
  const run = (task: () => Promise<unknown>): void => {
    setBusy(true)
    setError(null)
    task().then(
      () => {
        if (alive.current) setBusy(false)
      },
      (reason: unknown) => {
        if (!alive.current) return
        setBusy(false)
        setError(workItemErrorText(reason))
      },
    )
  }
  return [busy, error, run]
}

function frameProps(testId: string, props: CardFrameProps, kind: string) {
  return {
    ref: props.cardRef,
    className: 'cwl-anno-card',
    'data-testid': testId,
    'data-kind': kind,
    'data-active': props.active ? 'true' : undefined,
    'data-floating': props.floating ? 'true' : undefined,
    style: props.top === undefined ? undefined : { top: props.top },
    onClick: props.active ? undefined : props.onActivate,
  }
}

function Quote({ text, struck = false }: { readonly text: string; readonly struck?: boolean }): ReactElement {
  const short = text.length > 60 ? `${text.slice(0, 60)}…` : text
  return <p className="cwl-anno-quote" data-struck={struck ? 'true' : undefined}>{short}</p>
}

function SuggestionDiff({ suggestion }: { readonly suggestion: Suggestion }): ReactElement {
  return (
    <p className="cwl-anno-diff" data-testid={`suggestion-diff-${suggestion.suggestionId}`}>
      <del className="cwl-anno-del">{suggestion.anchor.quote}</del>
      {suggestion.replacement === '' ? null : <ins className="cwl-anno-ins">{suggestion.replacement}</ins>}
    </p>
  )
}

const SUGGESTION_STATUS_LABEL: Readonly<Record<Suggestion['status'], string>> = {
  open: '待处理',
  accepted: '已接受',
  rejected: '已拒绝',
  stale: '原文已改动',
}

function SuggestionActions({
  suggestion,
  actions,
}: {
  readonly suggestion: Suggestion
  readonly actions: WorkItemActions | null
}): ReactElement {
  const [busy, error, run] = useBusy()
  if (suggestion.status !== 'open') {
    return (
      <Chip className="cwl-chip" tone={suggestion.status === 'accepted' ? 'ok' : 'neutral'} testId={`suggestion-status-${suggestion.suggestionId}`}>
        {SUGGESTION_STATUS_LABEL[suggestion.status]}
      </Chip>
    )
  }
  return (
    <div className="cwl-anno-actions">
      <Button
        variant="primary"
        className="cwl-btn"
        testId={`suggestion-accept-${suggestion.suggestionId}`}
        disabled={busy || actions === null}
        onClick={(event) => {
          event.stopPropagation()
          if (actions !== null) run(() => actions.resolveSuggestion(suggestion.suggestionId, true))
        }}
      >
        接受
      </Button>
      <Button
        variant="secondary"
        className="cwl-btn"
        testId={`suggestion-reject-${suggestion.suggestionId}`}
        disabled={busy || actions === null}
        onClick={(event) => {
          event.stopPropagation()
          if (actions !== null) run(() => actions.resolveSuggestion(suggestion.suggestionId, false))
        }}
      >
        拒绝
      </Button>
      {error === null ? null : <span className="cwl-anno-error" role="alert">{error}</span>}
    </div>
  )
}

function ThreadCard(
  props: CardFrameProps & {
    readonly thread: AnnotationThread
    readonly linked: readonly Suggestion[]
    readonly actions: WorkItemActions | null
    readonly utcOffsetMinutes: number
  },
): ReactElement {
  const { thread, linked, actions, active, utcOffsetMinutes } = props
  const [reply, setReply] = useState('')
  const [busy, error, run] = useBusy()
  const att = useAttachments()
  const canReply = !att.reading && (reply.trim() !== '' || att.list.length > 0)
  const first = thread.comments[0]
  const rest = thread.comments.slice(1)
  const openSuggestions = linked.filter((suggestion) => suggestion.status === 'open')
  const stale = thread.anchorStatus === 'stale'

  const sendReply = (): void => {
    if (!canReply || actions === null) return
    run(async () => {
      await actions.reply(thread.threadId, reply.trim(), att.list)
      setReply('')
      att.clear()
    })
  }

  return (
    <article {...frameProps(`annotation-card-${thread.threadId}`, props, 'thread')}>
      {stale && thread.anchor !== null ? <Quote text={thread.anchor.quote} struck /> : null}
      {first === undefined ? null : (
        <div className="cwl-anno-thread-head" title={`${AUTHOR_LABEL[first.author]} · ${formatClock(first.createdAt, utcOffsetMinutes)}`}>
          <Avatar author={first.author} />
          <span className="cwl-anno-author">{AUTHOR_LABEL[first.author]}</span>
          {thread.anchor === null ? null : <span className="cwl-anno-quote-inline">{shortQuote(thread.anchor.quote)}</span>}
        </div>
      )}
      {first === undefined || first.body === '' ? null : <p className="cwl-anno-body">{first.body}</p>}
      <AttachmentList items={first?.attachments} />
      {active || openSuggestions.length !== 1
        ? rest.map((comment) => (
            <div className="cwl-anno-reply" key={comment.commentId} title={formatClock(comment.createdAt, utcOffsetMinutes)}>
              <Avatar author={comment.author} />
              <span>{comment.body}<AttachmentList items={comment.attachments} /></span>
            </div>
          ))
        : rest.length > 0
          ? <p className="cwl-anno-more">{rest.length} 条回复</p>
          : null}

      <div className="cwl-anno-tags">
        {thread.resolved ? <Chip className="cwl-chip" tone="ok">已解决</Chip> : null}
        {thread.anchorStatus === 'moved' ? <Chip className="cwl-chip" tone="neutral" testId={`annotation-moved-${thread.threadId}`}>位置已更新</Chip> : null}
        {stale ? <Chip className="cwl-chip" tone="warn">原文已改动</Chip> : null}
        {thread.askedAt !== null ? (
          <Chip className="cwl-chip" tone="model" testId={`annotation-asked-${thread.threadId}`}>
            已请主题修改 · {formatClock(thread.askedAt, utcOffsetMinutes)}
          </Chip>
        ) : null}
        {!active && openSuggestions.length === 1 ? (
          <Chip className="cwl-chip" tone="accent">1 条建议</Chip>
        ) : null}
      </div>

      {active
        ? linked.map((suggestion) => (
            <div className="cwl-anno-linked" key={suggestion.suggestionId} data-testid={`linked-suggestion-${suggestion.suggestionId}`}>
              <p className="cwl-anno-linked-head">{AUTHOR_LABEL[suggestion.author]}的建议</p>
              <SuggestionDiff suggestion={suggestion} />
              {suggestion.rationale === '' ? null : <p className="cwl-anno-rationale">{suggestion.rationale}</p>}
              <SuggestionActions suggestion={suggestion} actions={actions} />
            </div>
          ))
        : null}

      {active && actions !== null ? (
        <div className="cwl-anno-compose">
          <div className="cwl-att-compose" onPaste={att.onPaste}>
          <CommentInput
            label="回复"
            className="cwl-input"
            testId={`annotation-reply-${thread.threadId}`}
            placeholder="回复…"
            value={reply}
            disabled={busy}
            onValue={setReply}
            onSubmit={sendReply}
          />
          <AttachmentTray pending={att} disabled={busy} testId={`annotation-reply-${thread.threadId}`} />
          </div>
          <div className="cwl-anno-actions">
            <Button variant="primary" className="cwl-btn" testId={`annotation-send-${thread.threadId}`} disabled={busy || !canReply} onClick={sendReply}>
              回复
            </Button>
            {!thread.resolved && !stale ? (
              <Button
                variant="secondary"
                className="cwl-btn"
                testId={`annotation-ask-${thread.threadId}`}
                disabled={busy}
                title="把这条批注排队发给产出文档的主题，请它用建议模式修改"
                onClick={() => run(() => actions.askTopic(thread.threadId))}
              >
                让主题修改
              </Button>
            ) : null}
            <Button
              variant="ghost"
              className="cwl-btn"
              testId={`annotation-resolve-${thread.threadId}`}
              disabled={busy}
              onClick={() => run(() => actions.resolveThread(thread.threadId, !thread.resolved))}
            >
              {thread.resolved ? '重新打开' : '解决'}
            </Button>
          </div>
          {error === null ? null : <p className="cwl-anno-error" role="alert">{error}</p>}
        </div>
      ) : null}
    </article>
  )
}

function SuggestionCard(
  props: CardFrameProps & {
    readonly suggestion: Suggestion
    readonly actions: WorkItemActions | null
    readonly utcOffsetMinutes: number
  },
): ReactElement {
  const { suggestion, actions, active, utcOffsetMinutes } = props
  return (
    <article {...frameProps(`suggestion-card-${suggestion.suggestionId}`, props, 'suggestion')}>
      <p className="cwl-anno-comment-head">
        <span className="cwl-anno-author">{AUTHOR_LABEL[suggestion.author]}的建议</span>
        <span className="cwl-anno-time">{formatClock(suggestion.createdAt, utcOffsetMinutes)}</span>
      </p>
      <SuggestionDiff suggestion={suggestion} />
      {suggestion.rationale === '' || !active ? null : <p className="cwl-anno-rationale">{suggestion.rationale}</p>}
      {active ? <SuggestionActions suggestion={suggestion} actions={actions} /> : null}
    </article>
  )
}

function DraftCard(
  props: CardFrameProps & {
    readonly draft: Draft
    readonly quote: string
    readonly actions: WorkItemActions | null
    readonly onCancel: () => void
    readonly onSubmit: (text: string, attachments: readonly CommentAttachmentInput[]) => Promise<void>
  },
): ReactElement {
  const { draft, quote, onCancel, onSubmit } = props
  const [text, setText] = useState(draft.kind === 'suggest' ? quote : '')
  const [busy, error, run] = useBusy()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    inputRef.current?.focus()
    if (draft.kind === 'suggest') inputRef.current?.select()
  }, [draft.kind])
  const att = useAttachments()
  const canSubmit = draft.kind === 'comment' ? !att.reading && (text.trim() !== '' || att.list.length > 0) : text !== quote
  const submit = (): void => {
    if (canSubmit) run(() => onSubmit(draft.kind === 'comment' ? text.trim() : text, att.list))
  }
  return (
    <article {...frameProps('annotation-draft', props, 'draft')}>
      <p className="cwl-anno-comment-head">
        <span className="cwl-anno-author">{draft.kind === 'comment' ? '新批注' : '建议修改为'}</span>
      </p>
      {draft.kind === 'suggest' ? <Quote text={quote} struck /> : null}
      <div className="cwl-att-compose" onPaste={draft.kind === 'comment' ? att.onPaste : undefined}>
      <CommentInput
        label={draft.kind === 'comment' ? '批注内容' : '修改后的文字'}
        className="cwl-input"
        testId="annotation-draft-input"
        placeholder={draft.kind === 'comment' ? '写下批注…' : ''}
        value={text}
        disabled={busy}
        inputRef={inputRef}
        onValue={setText}
        onSubmit={submit}
      />
      {draft.kind === 'comment' ? <AttachmentTray pending={att} disabled={busy} testId="annotation-draft" /> : null}
      </div>
      <div className="cwl-anno-actions">
        <Button variant="primary" className="cwl-btn" testId="annotation-draft-save" disabled={busy || !canSubmit} onClick={submit}>
          {draft.kind === 'comment' ? '批注' : '提出建议'}
        </Button>
        <Button variant="ghost" className="cwl-btn" testId="annotation-draft-cancel" disabled={busy} onClick={onCancel}>
          取消
        </Button>
      </div>
      {error === null ? null : <p className="cwl-anno-error" role="alert">{error}</p>}
    </article>
  )
}

const AVATAR_CHAR: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '题', master: '主' }

/** 批注卡里的小头像：颜色区分作者，文字用作者的首字。 */
function Avatar({ author }: { readonly author: WorkItemAuthor }): ReactElement {
  return <span className="cwl-anno-avatar" data-author={author} aria-hidden="true">{AVATAR_CHAR[author]}</span>
}

function shortQuote(quote: string): string {
  return quote.length > 24 ? `${quote.slice(0, 24)}…` : quote
}

/**
 * 汇总卡正文：独立建议、或同一批注下有多条建议时用主题给的一句话说明；
 * 单条挂批注的建议仍列改动，能直接看出原文和新文。
 */
function summaryText(entries: ReadonlyArray<{ readonly suggestion: Suggestion }>): string {
  const perThread = new Map<string, number>()
  for (const { suggestion } of entries) {
    if (suggestion.threadId === null) continue
    perThread.set(suggestion.threadId, (perThread.get(suggestion.threadId) ?? 0) + 1)
  }
  const lines = entries.slice(0, 3).map(({ suggestion }) => {
    const rationale = suggestion.rationale.trim().replace(/[。；;]+$/u, '')
    const grouped = suggestion.threadId !== null && (perThread.get(suggestion.threadId) ?? 0) > 1
    const text = rationale !== '' && (suggestion.threadId === null || grouped) ? rationale : summaryLine(suggestion)
    return text
  })
  const body = lines.join('；')
  if (body === '') return ''
  return `${body}${/。$/u.test(body) ? '' : '。'}${entries.length > 3 ? ' …' : ''}`
}

/** 汇总卡里的一行：「原文」改为「新文」/ 删除「原文」。 */
function summaryLine(suggestion: Suggestion): string {
  const cut = (text: string): string => {
    const chars = Array.from(text.replace(/\s+/g, ' ').trim())
    return chars.length > 16 ? `${chars.slice(0, 16).join('')}…` : chars.join('')
  }
  return suggestion.replacement === ''
    ? `删除「${cut(suggestion.anchor.quote)}」`
    : `「${cut(suggestion.anchor.quote)}」改为「${cut(suggestion.replacement)}」`
}
