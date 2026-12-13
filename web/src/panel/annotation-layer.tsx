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
  type RefObject,
} from 'react'
import type { AnnotationComment, AnnotationThread, Suggestion, TextAnchor, WorkItemAuthor, WorkItemView, CommentAttachmentInput } from '../../../src/protocol/index.ts'
import { anchorFromRange, relocateAnchor } from '../../../src/core/index.ts'
import { MarkdownText } from '../host/markdown-text.tsx'
import { markdownOutline } from '../../../src/core/markdown-tools.ts'
import { DocumentOutline } from './document-outline.tsx'
import { createPortal } from 'react-dom'
import { Button } from '../shared/ui/button.tsx'
import { AttachmentList, AttachmentTray, useAttachments, type PendingAttachments } from './comment-attachments.tsx'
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

// ---------------------------------------------------------------------------
// 状态与 DOM 副作用
// ---------------------------------------------------------------------------

/** 待处理建议：suggestion 本身、承载它的卡片（没有卡时是自己）和原文位置。 */
interface OpenSuggestion {
  readonly suggestion: Suggestion
  readonly cardId: string
  readonly start: number
  readonly end: number
}

/** 把一条建议定位到源码：stale 时返回 null。 */
function locatedSuggestion(suggestion: Suggestion, cardId: string, text: string, revision: number): OpenSuggestion | null {
  const hit = relocateAnchor(text, revision, suggestion.anchor)
  return hit.status === 'stale' ? null : { suggestion, cardId, start: hit.start, end: hit.end }
}

/** 一条可定位卡片（批注 / 独立建议 / 草稿）自带的待处理建议。 */
function entrySuggestions(entry: Item, text: string, revision: number): OpenSuggestion[] {
  if (entry.kind === 'suggestion') return [{ suggestion: entry.suggestion, cardId: entry.id, start: entry.start, end: entry.end }]
  if (entry.kind !== 'thread') return []
  const list: OpenSuggestion[] = []
  for (const suggestion of entry.linked) {
    if (suggestion.status !== 'open') continue
    const found = locatedSuggestion(suggestion, entry.id, text, revision)
    if (found !== null) list.push(found)
  }
  return list
}

/** 待处理建议（独立的和挂在批注下的），按原文位置排序；cardId 是承载它的卡片。 */
function collectOpenSuggestions(items: readonly Item[], suggestions: readonly Suggestion[], text: string, revision: number): OpenSuggestion[] {
  const list: OpenSuggestion[] = []
  const seen = new Set<string>()
  for (const entry of items) {
    for (const found of entrySuggestions(entry, text, revision)) {
      list.push(found)
      seen.add(found.suggestion.suggestionId)
    }
  }
  for (const suggestion of suggestions) {
    if (suggestion.threadId !== null || suggestion.status !== 'open' || seen.has(suggestion.suggestionId)) continue
    const found = locatedSuggestion(suggestion, suggestion.suggestionId, text, revision)
    if (found !== null) list.push(found)
  }
  return list.sort((left, right) => left.start - right.start || left.end - right.end)
}

/** 正文里每条可定位卡片对应的锚点盒（相对卡片栏顶）。 */
function cardSlots(items: readonly Item[], boxes: ReadonlyMap<string, AnchorBox>, heights: ReadonlyMap<string, number>): CardSlot[] {
  const slots: CardSlot[] = []
  for (const entry of items) {
    const box = boxes.get(entry.id)
    if (box === undefined) continue
    slots.push({ id: entry.id, desired: box.top, height: heights.get(entry.id) ?? 64 })
  }
  return slots
}

/** 汇总卡跟在批注卡下面（间距 60），不贴着建议锚点；没有批注卡时退回最后一条建议下方。 */
function summaryBelow(
  items: readonly Item[],
  openSuggestions: readonly OpenSuggestion[],
  tops: ReadonlyMap<string, number>,
  heights: ReadonlyMap<string, number>,
  boxes: ReadonlyMap<string, AnchorBox>,
): number {
  let below = 0
  for (const entry of items) {
    if (entry.kind !== 'thread') continue
    const top = tops.get(entry.id)
    if (top !== undefined) below = Math.max(below, top + (heights.get(entry.id) ?? 64))
  }
  if (below !== 0) return below
  for (const entry of openSuggestions) below = Math.max(below, boxes.get(entry.cardId)?.bottom ?? 0)
  return below
}

function layoutAnnotationCards(
  items: readonly Item[],
  boxes: ReadonlyMap<string, AnchorBox>,
  heights: ReadonlyMap<string, number>,
  focusId: string | null,
  hasSummary: boolean,
  openSuggestions: readonly OpenSuggestion[],
): ReadonlyMap<string, number> {
  const slots = cardSlots(items, boxes, heights)
  if (!hasSummary) return layoutCards(slots, focusId, CARD_GAP)
  const firstPass = layoutCards(slots, focusId, CARD_GAP)
  const below = summaryBelow(items, openSuggestions, firstPass, heights, boxes)
  slots.push({ id: SUMMARY_ID, desired: below + (below === 0 ? CARD_GAP : 70), height: heights.get(SUMMARY_ID) ?? 114 })
  return layoutCards(slots, focusId, CARD_GAP)
}

/** 建议预览写进正文：行内替换接在原文后面，整块新增落在锚点所在块下方，并记下要画删除线的原文。 */
function paintSuggestionPreviews(
  root: Element,
  blocks: readonly LeafBlock[],
  entries: readonly OpenSuggestion[],
  sink: { readonly inline: InlinePreview[]; readonly blocks: HTMLElement[] },
): { readonly ranges: ReadonlyMap<string, readonly Range[]>; readonly marked: readonly Range[] } {
  const ranges = new Map<string, readonly Range[]>()
  const marked: Range[] = []
  for (const entry of entries) {
    const entryRanges = sourceToRanges(blocks, entry.start, entry.end)
    ranges.set(entry.suggestion.suggestionId, entryRanges)
    const preview = suggestionPreview(entry.suggestion)
    if (preview === null) continue
    if (preview.kind === 'block') {
      const last = entryRanges[entryRanges.length - 1]
      if (last === undefined) continue
      insertBlockPreview(root, last, entry.suggestion.suggestionId, preview.text, sink.blocks)
      continue
    }
    if (preview.markAnchor) marked.push(...entryRanges)
    const last = entryRanges[entryRanges.length - 1]
    if (last === undefined) continue
    insertInlinePreview(last, entry.suggestion.suggestionId, preview.text, sink.inline)
  }
  return { ranges, marked }
}

/** 没有单独卡片的独立建议：当前高亮补在它自己的锚点上。 */
function focusedSuggestionRanges(
  openSuggestions: readonly OpenSuggestion[],
  items: readonly Item[],
  suggestionRanges: ReadonlyMap<string, readonly Range[]>,
  focusId: string | null,
): readonly Range[] {
  const active: Range[] = []
  for (const entry of openSuggestions) {
    // 挂在批注下的建议由批注卡承载，不再单独高亮；独立建议没有卡片时才在这里补当前高亮。
    if (entry.suggestion.threadId !== null || entry.cardId !== focusId) continue
    if (items.some((item) => item.id === entry.suggestion.suggestionId)) continue
    const ranges = suggestionRanges.get(entry.suggestion.suggestionId)
    if (ranges !== undefined && ranges.length > 0) active.push(...ranges)
  }
  return active
}

/** 量每条卡片锚点相对卡片栏的位置，并收集批注 / 当前卡的高亮区间。 */
function measureAnnotationBoxes(
  grid: HTMLElement,
  blocks: readonly LeafBlock[],
  items: readonly Item[],
  openSuggestions: readonly OpenSuggestion[],
  focusId: string | null,
  suggestionRanges: ReadonlyMap<string, readonly Range[]>,
): { readonly boxes: ReadonlyMap<string, AnchorBox>; readonly threadRanges: readonly Range[]; readonly activeRanges: readonly Range[] } {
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
  activeRanges.push(...focusedSuggestionRanges(openSuggestions, items, suggestionRanges, focusId))
  return { boxes: next, threadRanges, activeRanges }
}

function applyAnnotationHighlights(marked: readonly Range[], threadRanges: readonly Range[], activeRanges: readonly Range[]): void {
  setHighlight(HIGHLIGHTS.thread, threadRanges)
  setHighlight(HIGHLIGHTS.active, activeRanges)
  setHighlight(HIGHLIGHTS.suggestion, marked)
}

/** 批注层共享的 DOM 引用与选区 / 草稿状态（按原来的 hook 顺序分段）。 */
function useAnnotationElements() {
  const gridRef = useRef<HTMLDivElement>(null)
  const docRef = useRef<HTMLDivElement>(null)
  const blocksRef = useRef<readonly LeafBlock[]>([])
  const cardEls = useRef(new Map<string, HTMLElement>())
  const [width, setWidth] = useState(0)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [toolbar, setToolbar] = useState<ToolbarState | null>(null)
  return { gridRef, docRef, blocksRef, cardEls, width, setWidth, activeId, setActiveId, draft, setDraft, toolbar, setToolbar }
}

function useAnnotationPanelState(text: string) {
  const [boxes, setBoxes] = useState<ReadonlyMap<string, AnchorBox>>(new Map())
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(new Map())
  const [showResolved, setShowResolved] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const [rootWidth, setRootWidth] = useState(0)
  const [outlineOpen, setOutlineOpen] = useState<boolean | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const outline = useMemo(() => markdownOutline(text), [text])
  return { boxes, setBoxes, heights, setHeights, showResolved, setShowResolved, rootRef, rootWidth, setRootWidth, outlineOpen, setOutlineOpen, archiveOpen, setArchiveOpen, outline }
}

function useAnnotationPlacement(args: {
  readonly view: WorkItemView
  readonly text: string
  readonly revision: number
  readonly elements: ReturnType<typeof useAnnotationElements>
  readonly panel: ReturnType<typeof useAnnotationPanelState>
}) {
  const { view, text, revision, elements, panel } = args
  // ---- 数据：可定位的卡片、失效与已解决的批注 ----
  const { items, stale, resolved } = useMemo(() => {
    const placed: Item[] = []
    const lost: AnnotationThread[] = []
    const done: AnnotationThread[] = []
    const locate = (anchor: TextAnchor): { start: number; end: number } | null => {
      const hit = relocateAnchor(text, revision, anchor)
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
    if (elements.draft !== null) placed.push({ id: DRAFT_ID, kind: 'draft', draft: elements.draft, start: elements.draft.start, end: elements.draft.end })
    return { items: placed, stale: lost, resolved: done }
  }, [view, text, revision, elements.draft])
  const openSuggestions = useMemo(
    () => collectOpenSuggestions(items, view.suggestions, text, revision),
    [items, text, revision, view.suggestions],
  )
  const previewsRef = useRef<{ inline: InlinePreview[]; blocks: HTMLElement[] }>({ inline: [], blocks: [] })
  const [stepIndex, setStepIndex] = useState(-1)
  const [acceptAll, setAcceptAll] = useState<{ readonly busy: boolean; readonly failed: number }>({ busy: false, failed: 0 })

  // 当前卡被处理掉（解决、接受）后清空。
  useEffect(() => {
    if (elements.activeId !== null && !items.some((entry) => entry.id === elements.activeId) && !openSuggestions.some((entry) => entry.cardId === elements.activeId)) {
      elements.setActiveId(null)
    }
  }, [items, openSuggestions, elements.activeId])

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
    const grid = elements.gridRef.current
    if (grid === null) return undefined
    const measure = (): void => {
      elements.setWidth(grid.getBoundingClientRect().width)
      panel.setRootWidth(panel.rootRef.current?.getBoundingClientRect().width ?? 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    if (panel.rootRef.current !== null) observer.observe(panel.rootRef.current)
    return () => observer.disconnect()
  }, [])

  return { items, stale, resolved, openSuggestions, previewsRef, stepIndex, setStepIndex, acceptAll, setAcceptAll, clearPreviews }
}

function useAnnotationLayout(args: {
  readonly text: string
  readonly revision: number
  readonly focusId: string | null
  readonly elements: ReturnType<typeof useAnnotationElements>
  readonly panel: ReturnType<typeof useAnnotationPanelState>
  readonly placement: ReturnType<typeof useAnnotationPlacement>
}) {
  const { text, revision, focusId, elements, panel, placement } = args
  const { items, openSuggestions, previewsRef, clearPreviews } = placement
  const { gridRef, docRef, blocksRef, cardEls, width } = elements
  const { boxes, heights, setBoxes, setHeights } = panel

  // ---- 锚点位置与高亮 ----
  useLayoutEffect(() => {
    const grid = gridRef.current
    const doc = docRef.current
    if (grid === null || doc === null) return
    clearPreviews()
    const blocks = collectBlocks(doc, text)
    blocksRef.current = blocks
    // 先算建议的预览并写进 DOM：行内替换会改变后面文字的换行，卡片位置要等它插完再量。
    const mdRoot = doc.querySelector('.cwl-md') ?? doc
    const painted = paintSuggestionPreviews(mdRoot, blocks, openSuggestions, previewsRef.current)
    const measured = measureAnnotationBoxes(grid, blocks, items, openSuggestions, focusId, painted.ranges)
    // 插过预览后文本节点被拆开，重收一遍给后面的选区 / 点击定位用。
    blocksRef.current = collectBlocks(doc, text)
    applyAnnotationHighlights(painted.marked, measured.threadRanges, measured.activeRanges)
    setBoxes((previous) => (sameBoxes(previous, measured.boxes) ? previous : measured.boxes))
  }, [items, openSuggestions, text, revision, focusId, width, clearPreviews])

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
  const tops = useMemo(
    () => layoutAnnotationCards(items, boxes, heights, focusId, hasSummary, openSuggestions),
    [items, boxes, heights, focusId, hasSummary, openSuggestions],
  )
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

  return { tops, gutterHeight, cardRef }
}

function useAnnotationController(props: AnnotatedDocumentProps) {
  const { view, actions, utcOffsetMinutes, onOpenPath, showThreads = true, onShowThreads, outlineSlot = null } = props
  const item = view.item
  const elements = useAnnotationElements()
  const panel = useAnnotationPanelState(item.text)
  const placement = useAnnotationPlacement({ view, text: item.text, revision: item.revision, elements, panel })
  const focusId = elements.draft !== null ? DRAFT_ID : elements.activeId
  const layout = useAnnotationLayout({ text: item.text, revision: item.revision, focusId, elements, panel, placement })

  const rail = elements.width > 0 && elements.width < RAIL_BELOW
  const hasSummary = placement.openSuggestions.length > 0
  const hasArchive = placement.stale.length > 0 || placement.resolved.length > 0

  // ---- 选区与点击 ----
  const readSelection = (): void => {
    const grid = elements.gridRef.current
    const doc = elements.docRef.current
    const selection = window.getSelection()
    if (grid === null || doc === null || selection === null || selection.isCollapsed || selection.rangeCount === 0) {
      elements.setToolbar(null)
      return
    }
    const range = selection.getRangeAt(0)
    if (!doc.contains(range.commonAncestorContainer)) {
      elements.setToolbar(null)
      return
    }
    const source = rangeToSource(elements.blocksRef.current, range, item.text)
    if (source === null) {
      elements.setToolbar(null)
      return
    }
    const rect = range.getBoundingClientRect()
    const origin = grid.getBoundingClientRect()
    elements.setToolbar({ x: rect.left - origin.left + rect.width / 2, y: rect.top - origin.top, ...source })
  }

  const onDocClick = (event: { clientX: number; clientY: number }): void => {
    const selection = window.getSelection()
    if (selection !== null && !selection.isCollapsed) return
    const at = pointToSource(elements.blocksRef.current, event.clientX, event.clientY)
    if (at === null) {
      elements.setActiveId(null)
      return
    }
    const hit = placement.items
      .filter((entry) => entry.kind !== 'draft' && entry.start <= at && at < entry.end)
      .sort((left, right) => left.end - left.start - (right.end - right.start))[0]
    elements.setActiveId(hit?.id ?? null)
  }

  const startDraft = (kind: Draft['kind']): void => {
    if (elements.toolbar === null) return
    onShowThreads?.()
    elements.setDraft({ kind, start: elements.toolbar.start, end: elements.toolbar.end })
    elements.setToolbar(null)
    elements.setActiveId(null)
    window.getSelection()?.removeAllRanges()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    if (elements.draft !== null) elements.setDraft(null)
    else if (elements.toolbar !== null) elements.setToolbar(null)
    else elements.setActiveId(null)
  }

  // ---- 建议汇总（P7）----
  const stepSuggestion = (): void => {
    if (placement.openSuggestions.length === 0) return
    const next = (placement.stepIndex + 1) % placement.openSuggestions.length
    placement.setStepIndex(next)
    const target = placement.openSuggestions[next]
    if (target === undefined) return
    elements.setActiveId(target.cardId)
    const box = panel.boxes.get(target.cardId)
    const grid = elements.gridRef.current
    const scroller = grid?.closest('.cwl-work-item-body')
    if (!(scroller instanceof HTMLElement)) return
    if (box !== undefined) {
      scroller.scrollTo({ top: Math.max(0, box.top - 48) })
      return
    }
    const ranges = sourceToRanges(elements.blocksRef.current, target.start, target.end)
    const rect = ranges[0]?.getBoundingClientRect()
    if (rect !== undefined) scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + rect.top - scroller.getBoundingClientRect().top - 80) })
  }

  const acceptAllSuggestions = (): void => {
    if (actions === null || placement.acceptAll.busy) return
    const ids = placement.openSuggestions.map((entry) => entry.suggestion.suggestionId)
    placement.setAcceptAll({ busy: true, failed: 0 })
    void (async () => {
      let failed = 0
      for (const id of ids) {
        try {
          await actions.resolveSuggestion(id, true)
        } catch {
          failed += 1
        }
      }
      placement.setAcceptAll({ busy: false, failed })
      placement.setStepIndex(-1)
    })()
  }

  const submitDraft = async (entry: Extract<Item, { readonly kind: 'draft' }>, text: string, attachments: readonly CommentAttachmentInput[]): Promise<void> => {
    if (actions === null) return
    const anchor = anchorFromRange(item.text, entry.start, entry.end, item.revision)
    if (entry.draft.kind === 'comment') {
      const { threadId } = await actions.addAnnotation(anchor, text, attachments)
      elements.setDraft(null)
      elements.setActiveId(threadId)
    } else {
      const { suggestionId } = await actions.propose(anchor, text, null)
      elements.setDraft(null)
      elements.setActiveId(suggestionId)
    }
  }

  return {
    ...elements,
    ...panel,
    ...placement,
    ...layout,
    item,
    suggestions: view.suggestions,
    actions,
    utcOffsetMinutes,
    showThreads,
    onOpenPath,
    outlineSlot,
    focusId,
    rail,
    hasSummary,
    hasArchive,
    readSelection,
    onDocClick,
    startDraft,
    onKeyDown,
    stepSuggestion,
    acceptAllSuggestions,
    submitDraft,
    cancelDraft: () => elements.setDraft(null),
    activate: (id: string) => elements.setActiveId(id),
    pick: (id: string) => elements.setActiveId(id === elements.activeId ? null : id),
    toggleResolved: () => panel.setShowResolved((value) => !value),
    toggleArchive: () => panel.setArchiveOpen((value) => !value),
    toggleOutline: () => panel.setOutlineOpen(!(panel.outlineOpen ?? panel.rootWidth >= 1100)),
  }
}

type AnnotationContext = ReturnType<typeof useAnnotationController>

// ---------------------------------------------------------------------------
// 渲染
// ---------------------------------------------------------------------------

function renderSummary(ctx: AnnotationContext): ReactElement | null {
  const entries = ctx.openSuggestions
  if (entries.length === 0) return null
  return (
    <section
      className="cwl-anno-summary"
      data-testid="suggestion-summary"
      data-kind="summary"
      aria-label="待处理建议"
      ref={ctx.rail ? undefined : ctx.cardRef(SUMMARY_ID)}
      style={ctx.rail ? undefined : { top: ctx.tops.get(SUMMARY_ID) ?? 0 }}
    >
      <p className="cwl-anno-summary-head">
        <Avatar author={entries[0]?.suggestion.author ?? 'topic'} />
        <span className="cwl-anno-author">建议 {entries.length} 处</span>
      </p>
      <p className="cwl-anno-summary-text">{summaryText(entries)}</p>
      {ctx.acceptAll.failed > 0 ? (
        <p className="cwl-anno-error" role="alert" data-testid="suggestion-accept-all-error">
          {ctx.acceptAll.failed} 处没能接受（和前面的修改重叠），请逐处处理。
        </p>
      ) : null}
      <div className="cwl-anno-actions">
        <Button variant="secondary" className="cwl-btn" testId="suggestion-step" onClick={ctx.stepSuggestion}>
          逐处查看
        </Button>
        <Button
          variant="primary"
          className="cwl-btn"
          testId="suggestion-accept-all"
          disabled={ctx.actions === null || ctx.acceptAll.busy}
          onClick={ctx.acceptAllSuggestions}
        >
          全部接受
        </Button>
      </div>
    </section>
  )
}

/** 找不到原文和已解决的批注：收在批注栏末尾（窄处在标记轨的弹层里），不再放到正文下方。 */
function renderArchive(ctx: AnnotationContext): ReactElement {
  return (
    <>
      {ctx.stale.length > 0 ? (
        <section className="cwl-anno-list" data-testid="annotation-stale" aria-label="找不到原文的批注">
          <h3 className="cwl-anno-list-title">找不到原文的批注（{ctx.stale.length}）</h3>
          {ctx.stale.map((thread) => (
            <ThreadCard
              key={thread.threadId}
              thread={thread}
              linked={ctx.suggestions.filter((suggestion) => suggestion.threadId === thread.threadId)}
              actions={ctx.actions}
              utcOffsetMinutes={ctx.utcOffsetMinutes}
              active={ctx.activeId === thread.threadId}
              floating={false}
              onActivate={() => ctx.activate(thread.threadId)}
            />
          ))}
        </section>
      ) : null}
      {ctx.resolved.length > 0 ? (
        <section className="cwl-anno-list" data-testid="annotation-resolved" aria-label="已解决的批注">
          <Button
            variant="ghost"
            className="cwl-btn cwl-anno-list-toggle"
            testId="annotation-resolved-toggle"
            ariaExpanded={ctx.showResolved}
            onClick={ctx.toggleResolved}
          >
            {ctx.showResolved ? '收起' : '显示'}已解决的批注（{ctx.resolved.length}）
          </Button>
          {ctx.showResolved
            ? ctx.resolved.map((thread) => (
                <ThreadCard
                  key={thread.threadId}
                  thread={thread}
                  linked={ctx.suggestions.filter((suggestion) => suggestion.threadId === thread.threadId)}
                  actions={ctx.actions}
                  utcOffsetMinutes={ctx.utcOffsetMinutes}
                  active={ctx.activeId === thread.threadId}
                  floating={false}
                  onActivate={() => ctx.activate(thread.threadId)}
                />
              ))
            : null}
        </section>
      ) : null}
    </>
  )
}

function renderOutline(ctx: AnnotationContext): ReactElement {
  const hasOutline = ctx.outline.length > 1
  const tocOpen = ctx.outlineOpen ?? ctx.rootWidth >= 1100
  return (
    <>
      {hasOutline && ctx.outlineSlot !== null
        ? createPortal(
            <Button
              variant="secondary"
              className="cwl-btn cwl-work-item-threads"
              testId="outline-toggle"
              ariaExpanded={tocOpen}
              ariaPressed={tocOpen}
              onClick={ctx.toggleOutline}
            >
              目录
            </Button>,
            ctx.outlineSlot,
          )
        : null}
      {hasOutline && tocOpen ? <DocumentOutline entries={ctx.outline} docked={ctx.rootWidth >= 820} docRef={ctx.docRef} /> : null}
    </>
  )
}

function renderDocPane(ctx: AnnotationContext): ReactElement {
  return (
    <div
      className="cwl-anno-doc"
      ref={ctx.docRef}
      data-testid="annotated-doc"
      data-suggestions={ctx.openSuggestions.length > 0 ? 'true' : undefined}
      onMouseUp={ctx.readSelection}
      onKeyUp={ctx.readSelection}
      onClick={ctx.onDocClick}
    >
      <MarkdownText text={ctx.item.text} className="cwl-work-item-md" onOpenPath={ctx.onOpenPath} />
    </div>
  )
}

function renderRail(ctx: AnnotationContext): ReactElement {
  return (
    <div className="cwl-anno-rail" data-testid="annotation-rail">
      {ctx.hasArchive ? (
        <Button
          variant="ghost"
          className="cwl-anno-marker"
          testId="annotation-archive-marker"
          ariaLabel="已解决和找不到原文的批注"
          ariaPressed={ctx.archiveOpen}
          onClick={ctx.toggleArchive}
        >
          …
        </Button>
      ) : null}
      {ctx.items.map((entry) => {
        const box = ctx.boxes.get(entry.id)
        if (box === undefined || entry.kind === 'draft') return null
        const count = entry.kind === 'thread' ? entry.thread.comments.length : 1
        return (
          <div key={entry.id} className="cwl-anno-marker-slot" style={{ top: box.top }}>
            <Button
              variant="ghost"
              className="cwl-anno-marker"
              testId={`annotation-marker-${entry.id}`}
              ariaLabel={entry.kind === 'thread' ? `批注，${count} 条评论` : '主题建议'}
              ariaPressed={entry.id === ctx.focusId}
              data={{ 'data-kind': entry.kind }}
              onClick={() => ctx.pick(entry.id)}
            >
              {entry.kind === 'thread' ? count : '改'}
            </Button>
          </div>
        )
      })}
    </div>
  )
}

function renderGutter(ctx: AnnotationContext): ReactElement {
  return (
    <div className="cwl-anno-gutter" data-testid="annotation-gutter" style={{ minHeight: ctx.gutterHeight }}>
      {renderSummary(ctx)}
      {ctx.items.map((entry) => renderCard(ctx, entry, false))}
      {ctx.hasArchive ? (
        <div className="cwl-anno-archive" style={{ marginTop: ctx.gutterHeight }}>{renderArchive(ctx)}</div>
      ) : null}
    </div>
  )
}

function renderSidebar(ctx: AnnotationContext): ReactElement | null {
  if (!ctx.showThreads) return null
  return ctx.rail ? renderRail(ctx) : renderGutter(ctx)
}

function renderArchiveFloat(ctx: AnnotationContext): ReactElement | null {
  if (!ctx.showThreads || !ctx.rail || !ctx.archiveOpen || !ctx.hasArchive) return null
  return <div className="cwl-anno-float cwl-anno-archive-float">{renderArchive(ctx)}</div>
}

function renderFocusedFloat(ctx: AnnotationContext): ReactElement | null {
  if (!ctx.showThreads || !ctx.rail) return null
  const focused = ctx.items.find((entry) => entry.id === ctx.focusId)
  if (focused === undefined) return null
  const box = ctx.boxes.get(focused.id)
  if (box === undefined) return null
  return <div className="cwl-anno-float" style={{ top: box.bottom + 6 }}>{renderCard(ctx, focused, true)}</div>
}

function renderToolbar(ctx: AnnotationContext): ReactElement | null {
  if (ctx.toolbar === null || ctx.actions === null) return null
  return (
    <div
      className="cwl-anno-toolbar"
      role="toolbar"
      aria-label="选中文字"
      data-testid="selection-toolbar"
      style={{ left: ctx.toolbar.x, top: ctx.toolbar.y }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <Button variant="ghost" className="cwl-btn" testId="selection-comment" onClick={() => ctx.startDraft('comment')}>
        批注
      </Button>
      <Button variant="ghost" className="cwl-btn" testId="selection-suggest" onClick={() => ctx.startDraft('suggest')}>
        建议修改
      </Button>
    </div>
  )
}

// ---- 卡片 ----
function renderCard(ctx: AnnotationContext, entry: Item, floating: boolean): ReactElement {
  const active = entry.id === ctx.focusId
  const common = {
    key: entry.id,
    active,
    floating,
    cardRef: floating ? undefined : ctx.cardRef(entry.id),
    top: floating ? undefined : ctx.tops.get(entry.id),
    onActivate: () => ctx.activate(entry.id),
  }
  if (entry.kind === 'draft') {
    return (
      <DraftCard
        {...common}
        draft={entry.draft}
        quote={ctx.item.text.slice(entry.start, entry.end)}
        actions={ctx.actions}
        onCancel={ctx.cancelDraft}
        onSubmit={(text, attachments) => ctx.submitDraft(entry, text, attachments)}
      />
    )
  }
  if (entry.kind === 'suggestion') {
    return <SuggestionCard {...common} suggestion={entry.suggestion} actions={ctx.actions} utcOffsetMinutes={ctx.utcOffsetMinutes} />
  }
  return (
    <ThreadCard
      {...common}
      thread={entry.thread}
      linked={entry.linked}
      actions={ctx.actions}
      utcOffsetMinutes={ctx.utcOffsetMinutes}
    />
  )
}

function renderRoot(ctx: AnnotationContext): ReactElement {
  const layout = !ctx.showThreads ? 'off' : ctx.rail ? 'rail' : 'gutter'
  const hasOutline = ctx.outline.length > 1
  return (
    <div className="cwl-anno" data-testid="annotated-document" data-layout={layout} data-outline={hasOutline || undefined} ref={ctx.rootRef} onKeyDown={ctx.onKeyDown}>
      {layout === 'rail' ? renderSummary(ctx) : null}
      <div className="cwl-anno-wrap">
      {renderOutline(ctx)}
      <div className="cwl-anno-grid" ref={ctx.gridRef}>
        {renderDocPane(ctx)}

        {renderSidebar(ctx)}

        {renderArchiveFloat(ctx)}

        {renderFocusedFloat(ctx)}

        {renderToolbar(ctx)}
      </div>
      </div>
    </div>
  )
}

export function AnnotatedDocument(props: AnnotatedDocumentProps): ReactElement {
  return renderRoot(useAnnotationController(props))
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

/** 批注卡的头：stale 原文、作者、锚点引用、首条正文与附件。 */
function ThreadHead(props: {
  readonly thread: AnnotationThread
  readonly first: AnnotationComment | undefined
  readonly stale: boolean
  readonly utcOffsetMinutes: number
}): ReactElement {
  const { thread, first, stale, utcOffsetMinutes } = props
  return (
    <>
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
    </>
  )
}

/** 批注卡的回复列表：当前卡、或只有一条建议时展开；否则折成条数。 */
function ThreadReplies(props: {
  readonly rest: readonly AnnotationComment[]
  readonly active: boolean
  readonly openCount: number
  readonly utcOffsetMinutes: number
}): ReactElement | null {
  const { rest, active, openCount, utcOffsetMinutes } = props
  if (active || openCount !== 1) {
    return (
      <>
        {rest.map((comment) => (
          <div className="cwl-anno-reply" key={comment.commentId} title={formatClock(comment.createdAt, utcOffsetMinutes)}>
            <Avatar author={comment.author} />
            <span>{comment.body}<AttachmentList items={comment.attachments} /></span>
          </div>
        ))}
      </>
    )
  }
  return rest.length > 0 ? <p className="cwl-anno-more">{rest.length} 条回复</p> : null
}

/** 批注卡的状态标签。 */
function ThreadTags(props: {
  readonly thread: AnnotationThread
  readonly active: boolean
  readonly openCount: number
  readonly utcOffsetMinutes: number
}): ReactElement {
  const { thread, active, openCount, utcOffsetMinutes } = props
  const stale = thread.anchorStatus === 'stale'
  return (
    <div className="cwl-anno-tags">
      {thread.resolved ? <Chip className="cwl-chip" tone="ok">已解决</Chip> : null}
      {thread.anchorStatus === 'moved' ? <Chip className="cwl-chip" tone="neutral" testId={`annotation-moved-${thread.threadId}`}>位置已更新</Chip> : null}
      {stale ? <Chip className="cwl-chip" tone="warn">原文已改动</Chip> : null}
      {thread.askedAt !== null ? (
        <Chip className="cwl-chip" tone="model" testId={`annotation-asked-${thread.threadId}`}>
          已请主题修改 · {formatClock(thread.askedAt, utcOffsetMinutes)}
        </Chip>
      ) : null}
      {!active && openCount === 1 ? (
        <Chip className="cwl-chip" tone="accent">1 条建议</Chip>
      ) : null}
    </div>
  )
}

/** 当前批注卡里挂着的建议。 */
function LinkedSuggestions(props: {
  readonly active: boolean
  readonly linked: readonly Suggestion[]
  readonly actions: WorkItemActions | null
}): ReactElement | null {
  const { active, linked, actions } = props
  if (!active) return null
  return (
    <>
      {linked.map((suggestion) => (
        <div className="cwl-anno-linked" key={suggestion.suggestionId} data-testid={`linked-suggestion-${suggestion.suggestionId}`}>
          <p className="cwl-anno-linked-head">{AUTHOR_LABEL[suggestion.author]}的建议</p>
          <SuggestionDiff suggestion={suggestion} />
          {suggestion.rationale === '' ? null : <p className="cwl-anno-rationale">{suggestion.rationale}</p>}
          <SuggestionActions suggestion={suggestion} actions={actions} />
        </div>
      ))}
    </>
  )
}

/** 批注卡的回复框与操作按钮。 */
function ThreadCompose(props: {
  readonly thread: AnnotationThread
  readonly actions: WorkItemActions
  readonly busy: boolean
  readonly canReply: boolean
  readonly error: string | null
  readonly reply: string
  readonly onReply: (value: string) => void
  readonly onSubmit: () => void
  readonly pending: PendingAttachments
  readonly run: (task: () => Promise<unknown>) => void
  readonly stale: boolean
}): ReactElement {
  const { thread, actions, busy, canReply, error, reply, onReply, onSubmit, pending, run, stale } = props
  return (
    <div className="cwl-anno-compose">
      <div className="cwl-att-compose" onPaste={pending.onPaste}>
      <CommentInput
        label="回复"
        className="cwl-input"
        testId={`annotation-reply-${thread.threadId}`}
        placeholder="回复…"
        value={reply}
        disabled={busy}
        onValue={onReply}
        onSubmit={onSubmit}
      />
      <AttachmentTray pending={pending} disabled={busy} testId={`annotation-reply-${thread.threadId}`} />
      </div>
      <div className="cwl-anno-actions">
        <Button variant="primary" className="cwl-btn" testId={`annotation-send-${thread.threadId}`} disabled={busy || !canReply} onClick={onSubmit}>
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
      <ThreadHead thread={thread} first={first} stale={stale} utcOffsetMinutes={utcOffsetMinutes} />
      <ThreadReplies rest={rest} active={active} openCount={openSuggestions.length} utcOffsetMinutes={utcOffsetMinutes} />
      <ThreadTags thread={thread} active={active} openCount={openSuggestions.length} utcOffsetMinutes={utcOffsetMinutes} />
      <LinkedSuggestions active={active} linked={linked} actions={actions} />
      {active && actions !== null ? (
        <ThreadCompose
          thread={thread}
          actions={actions}
          busy={busy}
          canReply={canReply}
          error={error}
          reply={reply}
          onReply={setReply}
          onSubmit={sendReply}
          pending={att}
          run={run}
          stale={stale}
        />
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

/** 草稿卡的头：新批注 / 建议修改，以及建议要替换的原文。 */
function DraftHead(props: { readonly kind: Draft['kind']; readonly quote: string }): ReactElement {
  const { kind, quote } = props
  return (
    <>
      <p className="cwl-anno-comment-head">
        <span className="cwl-anno-author">{kind === 'comment' ? '新批注' : '建议修改为'}</span>
      </p>
      {kind === 'suggest' ? <Quote text={quote} struck /> : null}
    </>
  )
}

/** 草稿卡的输入区：批注内容或修改后的文字，批注可带附件。 */
function DraftInput(props: {
  readonly kind: Draft['kind']
  readonly text: string
  readonly onText: (value: string) => void
  readonly busy: boolean
  readonly inputRef: RefObject<HTMLTextAreaElement>
  readonly onSubmit: () => void
  readonly pending: PendingAttachments
}): ReactElement {
  const { kind, text, onText, busy, inputRef, onSubmit, pending } = props
  return (
    <div className="cwl-att-compose" onPaste={kind === 'comment' ? pending.onPaste : undefined}>
    <CommentInput
      label={kind === 'comment' ? '批注内容' : '修改后的文字'}
      className="cwl-input"
      testId="annotation-draft-input"
      placeholder={kind === 'comment' ? '写下批注…' : ''}
      value={text}
      disabled={busy}
      inputRef={inputRef}
      onValue={onText}
      onSubmit={onSubmit}
    />
    {kind === 'comment' ? <AttachmentTray pending={pending} disabled={busy} testId="annotation-draft" /> : null}
    </div>
  )
}

/** 草稿卡的操作区：保存 / 取消与错误。 */
function DraftActions(props: {
  readonly kind: Draft['kind']
  readonly busy: boolean
  readonly canSubmit: boolean
  readonly error: string | null
  readonly onSubmit: () => void
  readonly onCancel: () => void
}): ReactElement {
  const { kind, busy, canSubmit, error, onSubmit, onCancel } = props
  return (
    <>
      <div className="cwl-anno-actions">
        <Button variant="primary" className="cwl-btn" testId="annotation-draft-save" disabled={busy || !canSubmit} onClick={onSubmit}>
          {kind === 'comment' ? '批注' : '提出建议'}
        </Button>
        <Button variant="ghost" className="cwl-btn" testId="annotation-draft-cancel" disabled={busy} onClick={onCancel}>
          取消
        </Button>
      </div>
      {error === null ? null : <p className="cwl-anno-error" role="alert">{error}</p>}
    </>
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
      <DraftHead kind={draft.kind} quote={quote} />
      <DraftInput kind={draft.kind} text={text} onText={setText} busy={busy} inputRef={inputRef} onSubmit={submit} pending={att} />
      <DraftActions kind={draft.kind} busy={busy} canSubmit={canSubmit} error={error} onSubmit={submit} onCancel={onCancel} />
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
