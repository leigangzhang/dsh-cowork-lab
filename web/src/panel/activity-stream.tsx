/**
 * 右侧 Cowork 面板「活动」标签（P6 补充，T-0046）：活动流。
 *
 * - 数据：live.activity()（GET /activity 的原型，核心 activityEntries，新的在前）；收到任意项目事件后按 seq 重读。
 * - 头部「活动流」+「实时」；右侧「Artifact 工作室」把左侧主区切到 Cowork。
 * - 类别 Chip：全部 / 计划 / 主题 / 合并 / 资料 / 规则。
 * - 按天分组（今天 / 昨天 / M 月 D 日），组头右侧 `N 条`；每条：类别色点、HH:MM、label、text、detail + 目标链接。
 * - 默认显示最近 7 条，其余收进「更早 N 条 ›」。
 * - 带 revoke 的插话条目（P7）多一个「撤回」；撤回失败时在条目下显示原因。
 */
import { useEffect, useState, type ReactElement } from 'react'
import { DEFAULT_RUN_PARAMS, type ActivityCategory, type ActivityEntry, type IsoTime, type StudioTarget } from '../../../src/protocol/index.ts'
import { mainAreaNavigation, openCoworkPanel, openWorkItem } from '../host/host-sim.ts'
import { Button } from '../shared/ui/button.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { LiveCore } from './live.ts'
import { formatClock } from './plan-view-data.ts'

const CATEGORY_FILTERS: ReadonlyArray<{ readonly id: 'all' | ActivityCategory; readonly label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'plan', label: '计划' },
  { id: 'topic', label: '主题' },
  { id: 'merge', label: '合并' },
  { id: 'asset', label: '资料' },
  { id: 'rule', label: '规则' },
]
type CategoryFilter = (typeof CATEGORY_FILTERS)[number]['id']

/** 默认显示的条数；其余收进「更早 N 条」。 */
export const ACTIVITY_RECENT = 7

const TARGET_LABEL: Readonly<Record<StudioTarget['kind'], string>> = {
  inbox: '收件箱',
  plan: '计划',
  'work-item': '查看',
  asset: '工作室',
}

/** 本地日期（按运行参数的时区）：天数序号，用来比较今天 / 昨天。 */
function localDay(at: IsoTime, offsetMinutes: number): { readonly index: number; readonly label: string } {
  const local = new Date(Date.parse(at) + offsetMinutes * 60_000)
  return {
    index: Math.floor(local.getTime() / 86_400_000),
    label: `${local.getUTCMonth() + 1} 月 ${local.getUTCDate()} 日`,
  }
}

export function dayLabel(at: IsoTime, now: IsoTime, offsetMinutes: number): string {
  const day = localDay(at, offsetMinutes)
  const today = localDay(now, offsetMinutes).index
  if (day.index === today) return '今天'
  if (day.index === today - 1) return '昨天'
  return day.label
}

interface DayGroup {
  readonly label: string
  readonly rows: ActivityEntry[]
}

interface RevokeError {
  readonly seq: number
  readonly text: string
}

/** 按天统计全部筛选结果，组头右侧显示的是全量条数而不是当前显示的条数。 */
function countByDay(
  entries: readonly ActivityEntry[],
  now: IsoTime,
  offsetMinutes: number,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    const label = dayLabel(entry.at, now, offsetMinutes)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return counts
}

/** 把当前显示的条目按天分组；相邻同一天的条目进同一组。 */
function groupByDay(
  entries: readonly ActivityEntry[],
  now: IsoTime,
  offsetMinutes: number,
): DayGroup[] {
  const groups: DayGroup[] = []
  for (const entry of entries) {
    const label = dayLabel(entry.at, now, offsetMinutes)
    const last = groups[groups.length - 1]
    if (last !== undefined && last.label === label) last.rows.push(entry)
    else groups.push({ label, rows: [entry] })
  }
  return groups
}

/** 跳到条目指向的位置；主题以当前工作项标题打开，读不到时退回 id。 */
function followEntry(live: LiveCore | null, entry: ActivityEntry): void {
  const target = entry.target
  if (target === null) return
  switch (target.kind) {
    case 'inbox':
      openCoworkPanel('topics', target.itemId)
      return
    case 'plan':
      openCoworkPanel('plan')
      return
    case 'asset':
      mainAreaNavigation.open('cowork')
      return
    case 'work-item':
      if (live === null) return
      void live.workItem(target.workItemId).then((view) => {
        openWorkItem(target.workItemId, view?.item.title ?? target.workItemId)
      })
  }
}

/** 撤回插话；失败时把原因交给调用方显示在该条目下。 */
function revokeEntry(
  live: LiveCore | null,
  entry: ActivityEntry,
  onError: (error: RevokeError | null) => void,
): void {
  if (live === null || entry.revoke === undefined) return
  onError(null)
  void live.revokeInterjection(entry.revoke.interjectionId).then(
    (problem) => {
      if (problem !== null) onError({ seq: entry.seq, text: problem })
    },
    (reason: unknown) => {
      console.error('撤回插话失败', reason)
      onError({ seq: entry.seq, text: '撤回失败，请稍后再试' })
    },
  )
}

export function ActivityStream({
  live,
  seq,
  emptyText,
}: {
  readonly live: LiveCore | null
  readonly seq: number
  readonly emptyText: string
}): ReactElement {
  const [entries, setEntries] = useState<readonly ActivityEntry[] | null>(null)
  const [filter, setFilter] = useState<CategoryFilter>('all')
  const [expanded, setExpanded] = useState(false)
  const [revokeError, setRevokeError] = useState<{ readonly seq: number; readonly text: string } | null>(null)
  const offset = DEFAULT_RUN_PARAMS.utcOffsetMinutes

  useEffect(() => {
    if (live === null) {
      setEntries([])
      return undefined
    }
    let alive = true
    void live.activity().then(
      (loaded) => {
        if (alive) setEntries(loaded)
      },
      (reason: unknown) => {
        console.error('活动流读取失败', reason)
        if (alive) setEntries([])
      },
    )
    return () => {
      alive = false
    }
  }, [live, seq])

  if (entries !== null && entries.length === 0) {
    return (
      <EmptyState className="cwl-empty" role="status" testId="panel-empty">
        {emptyText}
      </EmptyState>
    )
  }

  const all = entries ?? []
  const now = live?.now() ?? new Date().toISOString()
  const filtered = filter === 'all' ? all : all.filter((entry) => entry.category === filter)
  const shown = expanded ? filtered : filtered.slice(0, ACTIVITY_RECENT)
  const hidden = filtered.length - shown.length
  const dayCounts = countByDay(filtered, now, offset)
  const groups = groupByDay(shown, now, offset)

  const selectFilter = (id: CategoryFilter): void => {
    setFilter(id)
    setExpanded(false)
  }

  const revoke = (entry: ActivityEntry): void => revokeEntry(live, entry, setRevokeError)

  const follow = (entry: ActivityEntry): void => followEntry(live, entry)

  return (
    <div className="cwl-act" data-testid="activity-stream" data-loaded={entries === null ? 'false' : 'true'}>
      <ActivityHead />
      <ActivityChips filter={filter} onSelect={selectFilter} />

      <div className="cwl-act-groups">
        {groups.map((group) => (
          <ActivityDay
            key={group.label}
            group={group}
            count={dayCounts.get(group.label) ?? group.rows.length}
            offset={offset}
            revokeError={revokeError}
            onFollow={follow}
            onRevoke={revoke}
          />
        ))}
        {entries !== null && filtered.length === 0 ? (
          <p className="cwl-wil-none" data-testid="activity-none">这一类还没有活动。</p>
        ) : null}
        {hidden > 0 ? (
          <button
            type="button"
            className="cwl-wil-done cwl-act-more"
            data-testid="activity-more"
            onClick={() => setExpanded(true)}
          >
            <span className="cwl-wil-done-text">更早 {hidden} 条</span>
            <span className="cwl-wil-done-chevron" aria-hidden="true">›</span>
          </button>
        ) : null}
      </div>

      <footer className="cwl-wil-foot">活动流只追加、只读；收件箱只取其中需要你处理的项。</footer>
    </div>
  )
}

function ActivityHead(): ReactElement {
  return (
    <div className="cwl-act-head">
      <h3 className="cwl-act-title">
        活动流
        <span className="cwl-act-live"><span className="cwl-wil-live" aria-hidden="true" />实时</span>
      </h3>
      <Button
        variant="ghost"
        className="cwl-btn cwl-act-link cwl-act-studio"
        testId="activity-open-studio"
        onClick={() => mainAreaNavigation.open('cowork')}
      >
        Artifact 工作室
      </Button>
    </div>
  )
}

function ActivityChips({
  filter,
  onSelect,
}: {
  readonly filter: CategoryFilter
  readonly onSelect: (id: CategoryFilter) => void
}): ReactElement {
  return (
    <div className="cwl-act-chips" role="group" aria-label="类别">
      {CATEGORY_FILTERS.map((entry) => (
        <Button
          key={entry.id}
          variant="ghost"
          className="cwl-studio-chip"
          testId={`activity-filter-${entry.id}`}
          ariaPressed={filter === entry.id}
          onClick={() => onSelect(entry.id)}
        >
          {entry.label}
        </Button>
      ))}
    </div>
  )
}

function ActivityDay({
  group,
  count,
  offset,
  revokeError,
  onFollow,
  onRevoke,
}: {
  readonly group: DayGroup
  readonly count: number
  readonly offset: number
  readonly revokeError: RevokeError | null
  readonly onFollow: (entry: ActivityEntry) => void
  readonly onRevoke: (entry: ActivityEntry) => void
}): ReactElement {
  return (
    <section className="cwl-act-group" data-testid="activity-day">
      <h4 className="cwl-act-day">
        <span>{group.label}</span>
        <span className="cwl-act-day-count">{count} 条</span>
      </h4>
      <ol className="cwl-act-rows">
        {group.rows.map((entry) => (
          <ActivityRow
            key={entry.seq}
            entry={entry}
            offset={offset}
            revokeError={revokeError}
            onFollow={onFollow}
            onRevoke={onRevoke}
          />
        ))}
      </ol>
    </section>
  )
}

function ActivityRow({
  entry,
  offset,
  revokeError,
  onFollow,
  onRevoke,
}: {
  readonly entry: ActivityEntry
  readonly offset: number
  readonly revokeError: RevokeError | null
  readonly onFollow: (entry: ActivityEntry) => void
  readonly onRevoke: (entry: ActivityEntry) => void
}): ReactElement {
  return (
    <li
      key={entry.seq}
      className="cwl-act-row"
      data-testid={`activity-row-${entry.seq}`}
      data-category={entry.category}
    >
      <span className="cwl-act-dot" data-category={entry.category} aria-hidden="true" />
      <span className="cwl-act-time">{formatClock(entry.at, offset)}</span>
      <span className="cwl-act-body">
        <span className="cwl-act-label">{entry.label}</span>
        <span className="cwl-act-text">{entry.text}</span>
        <span className="cwl-act-detail">
          {entry.detail}
          {entry.target === null ? null : (
            <>
              {' · '}
              <Button
                variant="ghost"
                className="cwl-btn cwl-act-link"
                testId={`activity-link-${entry.seq}`}
                onClick={() => onFollow(entry)}
              >
                {TARGET_LABEL[entry.target.kind]}
              </Button>
            </>
          )}
          {entry.revoke === undefined ? null : (
            <>
              {' · '}
              <Button
                variant="ghost"
                className="cwl-btn cwl-act-link"
                testId={`activity-revoke-${entry.seq}`}
                onClick={() => onRevoke(entry)}
              >
                撤回
              </Button>
            </>
          )}
        </span>
        {revokeError !== null && revokeError.seq === entry.seq ? (
          <span className="cwl-act-error" role="alert" data-testid={`activity-revoke-error-${entry.seq}`}>
            {revokeError.text}
          </span>
        ) : null}
      </span>
    </li>
  )
}
