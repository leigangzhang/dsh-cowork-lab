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
import type { AnnotationThread, Suggestion, TextAnchor, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import { anchorFromRange, relocateAnchor } from '../../../src/core/index.ts'
import { MarkdownText } from '../host/markdown-text.tsx'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { Input } from '../shared/ui/field.tsx'
import { layoutCards, type CardSlot } from './annotation-map.ts'
import { collectBlocks, pointToSource, rangeToSource, setHighlight, sourceToRanges, type LeafBlock } from './annotation-dom.ts'
import { formatClock } from './plan-view-data.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

/** 正文栏宽度低于这个值时卡片栏收成标记轨。 */
export const RAIL_BELOW = 440
const CARD_GAP = 8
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
}

export function AnnotatedDocument({ view, actions, utcOffsetMinutes }: AnnotatedDocumentProps): ReactElement {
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

  // 待处理建议（独立的和挂在批注下的），按原文位置排序；cardId 是承载它的卡片。
  const openSuggestions = useMemo(() => {
    const list: Array<{ readonly suggestion: Suggestion; readonly cardId: string; readonly start: number; readonly end: number }> = []
    for (const entry of items) {
      if (entry.kind === 'suggestion') list.push({ suggestion: entry.suggestion, cardId: entry.id, start: entry.start, end: entry.end })
      if (entry.kind === 'thread') {
        for (const suggestion of entry.linked) {
          if (suggestion.status !== 'open') continue
          const hit = relocateAnchor(item.text, item.revision, suggestion.anchor)
          if (hit.status !== 'stale') list.push({ suggestion, cardId: entry.id, start: hit.start, end: hit.end })
        }
      }
    }
    return list.sort((left, right) => left.start - right.start || left.end - right.end)
  }, [items, item.text, item.revision])
  const [inserts, setInserts] = useState<ReadonlyArray<{ readonly id: string; readonly left: number; readonly top: number; readonly maxWidth: number; readonly text: string }>>([])
  const [stepIndex, setStepIndex] = useState(-1)
  const [acceptAll, setAcceptAll] = useState<{ readonly busy: boolean; readonly failed: number }>({ busy: false, failed: 0 })

  const focusId = draft !== null ? DRAFT_ID : activeId
  // 当前卡被处理掉（解决、接受）后清空。
  useEffect(() => {
    if (activeId !== null && !items.some((entry) => entry.id === activeId)) setActiveId(null)
  }, [items, activeId])

  // ---- 宽度 ----
  useLayoutEffect(() => {
    const grid = gridRef.current
    if (grid === null) return undefined
    const measure = (): void => setWidth(grid.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    return () => observer.disconnect()
  }, [])

  // ---- 锚点位置与高亮 ----
  useLayoutEffect(() => {
    const grid = gridRef.current
    const doc = docRef.current
    if (grid === null || doc === null) return
    const blocks = collectBlocks(doc, item.text)
    blocksRef.current = blocks
    const origin = grid.getBoundingClientRect().top
    const next = new Map<string, AnchorBox>()
    const threadRanges: Range[] = []
    const activeRanges: Range[] = []
    const suggestionRanges: Range[] = []
    for (const entry of items) {
      const ranges = sourceToRanges(blocks, entry.start, entry.end)
      const first = ranges[0]
      const last = ranges[ranges.length - 1]
      if (first === undefined || last === undefined) continue
      next.set(entry.id, { top: first.getBoundingClientRect().top - origin, bottom: last.getBoundingClientRect().bottom - origin })
      if (entry.id === focusId) activeRanges.push(...ranges)
      else if (entry.kind === 'thread') threadRanges.push(...ranges)
    }
    const gridBox = grid.getBoundingClientRect()
    const docRight = doc.getBoundingClientRect().right - gridBox.left
    const nextInserts: Array<{ readonly id: string; readonly left: number; readonly top: number; readonly maxWidth: number; readonly text: string }> = []
    for (const entry of openSuggestions) {
      const ranges = sourceToRanges(blocks, entry.start, entry.end)
      suggestionRanges.push(...ranges)
      const last = ranges[ranges.length - 1]
      if (last === undefined || entry.suggestion.replacement === '') continue
      const rects = last.getClientRects()
      const rect = rects[rects.length - 1] ?? last.getBoundingClientRect()
      const left = rect.left - gridBox.left
      nextInserts.push({
        id: entry.suggestion.suggestionId,
        left,
        top: rect.top - gridBox.top,
        maxWidth: Math.max(48, docRight - left),
        text: Array.from(entry.suggestion.replacement.replace(/\s+/g, ' ').trim()).slice(0, 40).join(''),
      })
    }
    setInserts((previous) => (JSON.stringify(previous) === JSON.stringify(nextInserts) ? previous : nextInserts))
    setHighlight(HIGHLIGHTS.thread, threadRanges)
    setHighlight(HIGHLIGHTS.active, activeRanges)
    setHighlight(HIGHLIGHTS.suggestion, suggestionRanges)
    setBoxes((previous) => (sameBoxes(previous, next) ? previous : next))
  }, [items, openSuggestions, item.text, item.revision, focusId, width])

  useEffect(
    () => () => {
      for (const name of Object.values(HIGHLIGHTS)) setHighlight(name, [])
    },
    [],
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
    // P7：汇总卡排在最后一条建议的锚点下面（设计稿位置），不挤动锚点更靠前的卡片。
    if (hasSummary) {
      let below = 0
      for (const entry of openSuggestions) below = Math.max(below, boxes.get(entry.cardId)?.bottom ?? 0)
      slots.push({ id: SUMMARY_ID, desired: below + CARD_GAP, height: heights.get(SUMMARY_ID) ?? 96 })
    }
    for (const entry of items) {
      const box = boxes.get(entry.id)
      if (box === undefined) continue
      slots.push({ id: entry.id, desired: box.top, height: heights.get(entry.id) ?? 64 })
    }
    return layoutCards(slots, focusId, CARD_GAP)
  }, [items, boxes, heights, focusId, hasSummary, openSuggestions])

  const gutterHeight = useMemo(() => {
    let bottom = 0
    for (const [id, top] of tops) bottom = Math.max(bottom, top + (heights.get(id) ?? 64))
    return bottom
  }, [tops, heights])

  const cardRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el === null) cardEls.current.delete(id)
      else cardEls.current.set(id, el)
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
    if (box !== undefined && grid !== null) {
      const scroller = grid.closest('.cwl-work-item-body')
      if (scroller instanceof HTMLElement) scroller.scrollTo({ top: Math.max(0, box.top - 48) })
    }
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
      aria-label="待处理建议"
      ref={rail ? undefined : cardRef(SUMMARY_ID)}
      style={rail ? undefined : { top: tops.get(SUMMARY_ID) ?? 0 }}
    >
      <p className="cwl-anno-comment-head">
        <span className="cwl-anno-author">建议 {openSuggestions.length} 处</span>
      </p>
      <p className="cwl-anno-summary-text">
        {openSuggestions.slice(0, 3).map((entry) => summaryLine(entry.suggestion)).join('；')}
        {openSuggestions.length > 3 ? ' …' : ''}
      </p>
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
          onSubmit={async (text) => {
            if (actions === null) return
            const anchor = anchorFromRange(item.text, entry.start, entry.end, item.revision)
            if (entry.draft.kind === 'comment') {
              const { threadId } = await actions.addAnnotation(anchor, text)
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

  return (
    <div className="cwl-anno" data-testid="annotated-document" data-layout={rail ? 'rail' : 'gutter'} onKeyDown={onKeyDown}>
      {rail ? summary : null}
      <div className="cwl-anno-grid" ref={gridRef}>
        {inserts.map((entry) => (
          <ins
            key={entry.id}
            className="cwl-anno-ins-inline"
            data-testid={`suggestion-inline-${entry.id}`}
            style={{ left: entry.left, top: entry.top, maxWidth: entry.maxWidth }}
          >
            {entry.text}
          </ins>
        ))}
        <div
          className="cwl-anno-doc"
          ref={docRef}
          data-testid="annotated-doc"
          data-suggestions={openSuggestions.length > 0 ? 'true' : undefined}
          onMouseUp={readSelection}
          onKeyUp={readSelection}
          onClick={onDocClick}
        >
          <MarkdownText text={item.text} className="cwl-work-item-md" />
        </div>

        {rail ? (
          <div className="cwl-anno-rail" data-testid="annotation-rail">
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
          </div>
        )}

        {rail && focused !== undefined && focusedBox !== undefined ? (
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

      {stale.length > 0 || resolved.length > 0 ? (
        <footer className="cwl-anno-footer">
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
        </footer>
      ) : null}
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
  const first = thread.comments[0]
  const rest = thread.comments.slice(1)
  const openSuggestions = linked.filter((suggestion) => suggestion.status === 'open')
  const stale = thread.anchorStatus === 'stale'

  const sendReply = (): void => {
    const body = reply.trim()
    if (body === '' || actions === null) return
    run(async () => {
      await actions.reply(thread.threadId, body)
      setReply('')
    })
  }

  return (
    <article {...frameProps(`annotation-card-${thread.threadId}`, props, 'thread')}>
      {stale && thread.anchor !== null ? <Quote text={thread.anchor.quote} struck /> : null}
      {first === undefined ? null : <Comment author={first.author} at={first.createdAt} body={first.body} utc={utcOffsetMinutes} />}
      {active
        ? rest.map((comment) => (
            <Comment key={comment.commentId} author={comment.author} at={comment.createdAt} body={comment.body} utc={utcOffsetMinutes} />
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
        {!active && openSuggestions.length > 0 ? (
          <Chip className="cwl-chip" tone="accent">{openSuggestions.length} 条建议</Chip>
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
          <Input
            label="回复"
            className="cwl-input"
            testId={`annotation-reply-${thread.threadId}`}
            placeholder="回复…"
            value={reply}
            disabled={busy}
            onValue={setReply}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) sendReply()
            }}
          />
          <div className="cwl-anno-actions">
            <Button variant="primary" className="cwl-btn" testId={`annotation-send-${thread.threadId}`} disabled={busy || reply.trim() === ''} onClick={sendReply}>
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
    readonly onSubmit: (text: string) => Promise<void>
  },
): ReactElement {
  const { draft, quote, onCancel, onSubmit } = props
  const [text, setText] = useState(draft.kind === 'suggest' ? quote : '')
  const [busy, error, run] = useBusy()
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current?.focus()
    if (draft.kind === 'suggest') inputRef.current?.select()
  }, [draft.kind])
  const canSubmit = draft.kind === 'comment' ? text.trim() !== '' : text !== quote
  const submit = (): void => {
    if (canSubmit) run(() => onSubmit(draft.kind === 'comment' ? text.trim() : text))
  }
  return (
    <article {...frameProps('annotation-draft', props, 'draft')}>
      <p className="cwl-anno-comment-head">
        <span className="cwl-anno-author">{draft.kind === 'comment' ? '新批注' : '建议修改为'}</span>
      </p>
      {draft.kind === 'suggest' ? <Quote text={quote} struck /> : null}
      <Input
        label={draft.kind === 'comment' ? '批注内容' : '修改后的文字'}
        className="cwl-input"
        testId="annotation-draft-input"
        placeholder={draft.kind === 'comment' ? '写下批注…' : ''}
        value={text}
        disabled={busy}
        inputRef={inputRef}
        onValue={setText}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) submit()
        }}
      />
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

function Comment({
  author,
  at,
  body,
  utc,
}: {
  readonly author: WorkItemAuthor
  readonly at: string
  readonly body: string
  readonly utc: number
}): ReactElement {
  return (
    <div className="cwl-anno-comment">
      <p className="cwl-anno-comment-head">
        <span className="cwl-anno-author" data-author={author}>{AUTHOR_LABEL[author]}</span>
        <span className="cwl-anno-time">{formatClock(at, utc)}</span>
      </p>
      <p className="cwl-anno-body">{body}</p>
    </div>
  )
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
