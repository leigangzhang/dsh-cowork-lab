/**
 * 右侧 Cowork 面板「工作项」标签（P6 补充，T-0045）：工作项列表。
 *
 * - 数据：live.workItemViews() + 本地投影里的任务（标题、状态），阶段由核心 workItemStage 算；
 *   收到任意项目事件后按 seq 重读。
 * - 阶段 Chip：全部 / 待确认 / 需反馈 / 进行中（带计数）；右侧搜索图标展开后按标题过滤。
 * - 分组顺序：待确认、需反馈、进行中；已完成收成底部一条虚线框，点开展开。
 * - 行：种类徽标、标题、副标题（任务 · taskId · 批注 N）、相对时间；点行在右侧栏开标签（同一 id 不重开）。
 */
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactElement } from 'react'
import type { IsoTime, Task, WorkItemKind, WorkItemStage, WorkItemView } from '../../../src/protocol/index.ts'
import { workItemStage, type Projection } from '../../../src/core/index.ts'
import { openWorkItem, sidebarRightTabs, workItemTabId } from '../host/host-sim.ts'
import { Button } from '../shared/ui/button.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { Input } from '../shared/ui/field.tsx'
import type { LiveCore } from './live.ts'

export interface WorkItemSummary {
  readonly view: WorkItemView
  readonly stage: WorkItemStage
  readonly task: Task | null
  readonly openThreads: number
}

/** 种类徽标：markdown MD、diagram 图、canvas 画。宿主标签的小图标也用它。 */
export const KIND_BADGE: Readonly<Record<WorkItemKind, string>> = {
  markdown: 'MD',
  diagram: '图',
  canvas: '画',
}

export function KindBadge({ kind, small = false }: { readonly kind: WorkItemKind; readonly small?: boolean }): ReactElement {
  return (
    <span className="cwl-wil-kind" data-kind={kind} data-size={small ? 'small' : undefined} aria-hidden="true">
      {KIND_BADGE[kind]}
    </span>
  )
}

/** 待确认 + 需反馈：宿主 Cowork 标签上的计数徽标。 */
export function attentionCount(summaries: readonly WorkItemSummary[]): number {
  return summaries.filter((entry) => entry.stage === 'confirm' || entry.stage === 'feedback').length
}

/** 全部工作项的摘要；live 为 null 时是空表。 */
export function useWorkItemSummaries(
  live: LiveCore | null,
  projection: Projection,
): readonly WorkItemSummary[] | null {
  const [views, setViews] = useState<readonly WorkItemView[] | null>(null)
  const seq = projection.seq
  useEffect(() => {
    if (live === null) {
      setViews([])
      return undefined
    }
    let alive = true
    void live.workItemViews().then(
      (loaded) => {
        if (alive) setViews(loaded)
      },
      (reason: unknown) => {
        console.error('工作项列表读取失败', reason)
        if (alive) setViews([])
      },
    )
    return () => {
      alive = false
    }
  }, [live, seq])
  return useMemo(() => {
    if (views === null) return null
    return views.map((view) => {
      const task = view.item.taskId === null ? null : projection.tasks.get(view.item.taskId) ?? null
      return {
        view,
        task,
        stage: workItemStage(view, task?.status ?? null),
        openThreads: view.threads.filter((thread) => !thread.resolved).length,
      }
    })
  }, [views, projection])
}

const STAGE_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'confirm', label: '待确认' },
  { id: 'feedback', label: '需反馈' },
  { id: 'active', label: '进行中' },
] as const
type StageFilter = (typeof STAGE_FILTERS)[number]['id']

const GROUPS = STAGE_FILTERS.filter((entry) => entry.id !== 'all') as ReadonlyArray<{
  readonly id: Exclude<WorkItemStage, 'done'>
  readonly label: string
}>

/** 相对时间：不到 1 小时按分钟（至少 1），不到 1 天按小时，其余按天。 */
export function relativeTime(at: IsoTime, now: IsoTime): string {
  const minutes = Math.max(1, Math.floor((Date.parse(now) - Date.parse(at)) / 60_000))
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时`
  return `${Math.floor(hours / 24)} 天`
}

function subtitle(entry: WorkItemSummary): string {
  const parts = entry.task === null ? ['手动打开'] : [entry.task.title, entry.task.taskId]
  if (entry.openThreads > 0) parts.push(`批注 ${entry.openThreads}`)
  return parts.join(' · ')
}

function filterByTitle(entries: readonly WorkItemSummary[], query: string): readonly WorkItemSummary[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return entries
  return entries.filter((entry) => entry.view.item.title.toLowerCase().includes(needle))
}

function countStages(entries: readonly WorkItemSummary[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>([['all', entries.length]])
  for (const entry of entries) counts.set(entry.stage, (counts.get(entry.stage) ?? 0) + 1)
  return counts
}

interface StageChipsProps {
  readonly filter: StageFilter
  readonly counts: ReadonlyMap<string, number>
  readonly onFilter: (filter: StageFilter) => void
}

function StageChips(props: StageChipsProps): ReactElement {
  return (
    <div className="cwl-wil-chips" role="group" aria-label="阶段">
      {STAGE_FILTERS.map((entry) => (
        <Button
          key={entry.id}
          variant="ghost"
          className="cwl-studio-chip"
          testId={`work-item-filter-${entry.id}`}
          ariaPressed={props.filter === entry.id}
          onClick={() => props.onFilter(entry.id)}
        >
          {entry.label}
          <span className="cwl-studio-chip-count">{props.counts.get(entry.id) ?? 0}</span>
        </Button>
      ))}
    </div>
  )
}

interface SearchButtonProps {
  readonly open: boolean
  readonly onToggle: () => void
}

function SearchButton(props: SearchButtonProps): ReactElement {
  return (
    <Button
      variant="ghost"
      className="cwl-btn cwl-wil-search-btn"
      testId="work-item-search-toggle"
      ariaLabel="搜索工作项"
      ariaPressed={props.open}
      onClick={props.onToggle}
    >
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </Button>
  )
}

interface SearchBarProps {
  readonly open: boolean
  readonly query: string
  readonly onQuery: (value: string) => void
}

function SearchBar(props: SearchBarProps): ReactElement | null {
  if (!props.open) return null
  return (
    <Input
      className="cwl-input cwl-wil-search"
      testId="work-item-search"
      label="按标题过滤"
      placeholder="按标题过滤"
      type="search"
      value={props.query}
      onValue={props.onQuery}
    />
  )
}

interface WorkItemRowProps {
  readonly entry: WorkItemSummary
  readonly now: IsoTime
  readonly openIds: ReadonlySet<string>
}

function WorkItemRow(props: WorkItemRowProps): ReactElement {
  const { item } = props.entry.view
  const tabId = workItemTabId(item.workItemId)
  return (
    <li>
      <button
        type="button"
        className="cwl-wil-row"
        data-testid={`work-item-row-${item.workItemId}`}
        data-stage={props.entry.stage}
        data-open={props.openIds.has(tabId) ? 'true' : undefined}
        onClick={() => openWorkItem(item.workItemId, item.title)}
      >
        <KindBadge kind={item.kind} />
        <span className="cwl-wil-text">
          <span className="cwl-wil-title">{item.title}</span>
          <span className="cwl-wil-sub" data-testid={`work-item-row-sub-${item.workItemId}`}>{subtitle(props.entry)}</span>
        </span>
        <span className="cwl-wil-time">{relativeTime(item.updatedAt, props.now)}</span>
      </button>
    </li>
  )
}

interface WorkItemGroupsProps {
  readonly filter: StageFilter
  readonly entries: readonly WorkItemSummary[]
  readonly now: IsoTime
  readonly openIds: ReadonlySet<string>
}

function WorkItemGroups(props: WorkItemGroupsProps): ReactElement {
  return (
    <>
      {GROUPS.filter((group) => props.filter === 'all' || props.filter === group.id).map((group) => {
        const rows = props.entries.filter((entry) => entry.stage === group.id)
        if (rows.length === 0) return null
        return (
          <section key={group.id} className="cwl-wil-group" data-testid={`work-item-group-${group.id}`}>
            <h3 className="cwl-wil-group-head">
              <span>{group.label}</span>
              <span className="cwl-wil-group-count">{rows.length}</span>
            </h3>
            <ul className="cwl-wil-rows">
              {rows.map((entry) => (
                <WorkItemRow key={entry.view.item.workItemId} entry={entry} now={props.now} openIds={props.openIds} />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

interface DoneGroupProps {
  readonly filter: StageFilter
  readonly entries: readonly WorkItemSummary[]
  readonly open: boolean
  readonly now: IsoTime
  readonly openIds: ReadonlySet<string>
  readonly onToggle: () => void
}

function DoneGroup(props: DoneGroupProps): ReactElement | null {
  if (props.filter !== 'all') return null
  const done = props.entries.filter((entry) => entry.stage === 'done')
  if (done.length === 0) return null
  return (
    <section className="cwl-wil-group" data-testid="work-item-group-done">
      <button
        type="button"
        className="cwl-wil-done"
        data-testid="work-item-done-toggle"
        aria-expanded={props.open}
        onClick={props.onToggle}
      >
        <span className="cwl-wil-done-check" aria-hidden="true">✓</span>
        <span className="cwl-wil-done-text">
          已完成 {done.length} 个工作项 · {done.slice(0, 2).map((entry) => entry.view.item.title).join('、')}
          {done.length > 2 ? ' 等' : ''}
        </span>
        <span className="cwl-wil-done-chevron" aria-hidden="true">{props.open ? '⌄' : '›'}</span>
      </button>
      {props.open ? (
        <ul className="cwl-wil-rows">
          {done.map((entry) => (
            <WorkItemRow key={entry.view.item.workItemId} entry={entry} now={props.now} openIds={props.openIds} />
          ))}
        </ul>
      ) : null}
    </section>
  )
}

interface NoMatchesProps {
  readonly summaries: readonly WorkItemSummary[] | null
  readonly matched: readonly WorkItemSummary[]
}

function NoMatches(props: NoMatchesProps): ReactElement | null {
  if (props.summaries === null || props.matched.length > 0) return null
  return <p className="cwl-wil-none" data-testid="work-item-none">没有匹配的工作项。</p>
}

export function WorkItemList({
  live,
  projection,
  emptyText,
}: {
  readonly live: LiveCore | null
  readonly projection: Projection
  readonly emptyText: string
}): ReactElement {
  const summaries = useWorkItemSummaries(live, projection)
  const tabs = useSyncExternalStore(sidebarRightTabs.subscribe, sidebarRightTabs.getSnapshot)
  const [filter, setFilter] = useState<StageFilter>('all')
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [doneOpen, setDoneOpen] = useState(false)
  const now = live?.now() ?? new Date().toISOString()

  const all = summaries ?? []
  const matched = filterByTitle(all, query)
  const counts = countStages(all)
  const openIds = new Set(tabs.tabs.map((tab) => tab.id))

  if (summaries !== null && all.length === 0) {
    return (
      <EmptyState className="cwl-empty" role="status" testId="panel-empty">
        {emptyText}
      </EmptyState>
    )
  }

  return (
    <div className="cwl-wil" data-testid="work-item-list" data-loaded={summaries === null ? 'false' : 'true'}>
      <div className="cwl-wil-bar">
        <StageChips filter={filter} counts={counts} onFilter={setFilter} />
        <SearchButton
          open={searchOpen}
          onToggle={() => {
            setSearchOpen((value) => !value)
            setQuery('')
          }}
        />
      </div>
      <SearchBar open={searchOpen} query={query} onQuery={setQuery} />

      <div className="cwl-wil-groups">
        <WorkItemGroups filter={filter} entries={matched} now={now} openIds={openIds} />
        <DoneGroup
          filter={filter}
          entries={matched}
          open={doneOpen}
          now={now}
          openIds={openIds}
          onToggle={() => setDoneOpen((value) => !value)}
        />
        <NoMatches summaries={summaries} matched={matched} />
      </div>

      <footer className="cwl-wil-foot">
        <span className="cwl-wil-live" aria-hidden="true" />
        实时更新中 · 主题产出的文档、图表、画布自动成为工作项
      </footer>
    </div>
  )
}
