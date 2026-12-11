/**
 * 甘特视图（T-0028；T-0052 补头部 / 图例 / 依赖提示 / 受阻）：计划页「甘特」标签，数据来自核心 ganttLayout。
 *
 * - 头部：左「预计完成 <layout.to>」，右侧「小时 / 天」刻度与「适应」按钮；天刻度在跨度不足一天时禁用，
 *   适应把时间轴缩到面板宽度、不横向滚动（窄屏不再用 520px 最小宽度）。
 * - 左侧任务列按 Feature 分组（任务号 + 标题），右侧时间轴从 layout.from 到 layout.to；
 *   小时刻度按跨度取 15 分钟 / 30 分钟 / 1 小时 / 2 小时，天刻度落在本地午夜并显示 M/D。
 * - 条按 bar.kind：done 实心（ok）、active 实心（accent）+ 到 expectedEnd 的虚线余量、
 *   estimated 只描边（muted）、cancelled 浅色并带删除线标签；bar 为 null 的行只留标题。
 *   blocked 的条加 danger 描边，条后写「受阻」；「待审核」需要 inbox 数据，见交付说明。
 * - 一条竖线标出现在（PlanViewData.now）；悬停条显示任务号、状态、开始–结束、活跃耗时、前驱 / 后继。
 * - 底部图例：实际运行 / 已完成 / 预计 / 取消。
 * - 窄面板：任务列收窄到任务号，时间轴横向滚动，标签列吸在左边。
 */
import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { DEFAULT_RUN_PARAMS, type TaskId } from '../../../src/protocol/index.ts'
import {
  effectiveRunParams,
  ganttLayout,
  taskPredecessors,
  type GanttRow,
} from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Tooltip } from '../shared/ui/tooltip.tsx'
import {
  formatClock,
  formatMinutes,
  TASK_STATUS_LABEL,
  type PlanViewData,
} from './plan-view-data.ts'
import { ensurePlanGanttStyles } from './plan-gantt-styles.ts'

ensurePlanGanttStyles()

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS
const TICK_STEPS_MINUTES = [15, 30, 60, 120] as const
const LEGEND = [
  { kind: 'active', label: '实际运行' },
  { kind: 'done', label: '已完成' },
  { kind: 'estimated', label: '预计' },
  { kind: 'idle', label: '空闲未上报' },
  { kind: 'wait', label: '等审批' },
  { kind: 'block', label: '阻塞' },
  { kind: 'critical', label: '关键路径' },
  { kind: 'cancelled', label: '取消' },
] as const
type GanttScale = 'hour' | 'day'

interface RowGroup {
  readonly featureId: string
  readonly title: string
  readonly rows: readonly GanttRow[]
}

/** 按 Feature 顺序分组；Feature 不在 features 里时按 featureId 补一组。 */
function groupRows(data: PlanViewData, rows: readonly GanttRow[]): readonly RowGroup[] {
  const rowsByFeature = new Map<string, GanttRow[]>()
  for (const row of rows) {
    const group = rowsByFeature.get(row.featureId) ?? []
    group.push(row)
    rowsByFeature.set(row.featureId, group)
  }

  const groups: RowGroup[] = []
  for (const feature of data.features) {
    const featureRows = rowsByFeature.get(feature.featureId)
    if (featureRows === undefined) continue
    rowsByFeature.delete(feature.featureId)
    groups.push({ featureId: feature.featureId, title: feature.title, rows: featureRows })
  }
  for (const [featureId, featureRows] of rowsByFeature) {
    groups.push({ featureId, title: featureId, rows: featureRows })
  }
  return groups
}

/** 从 layout 的跨度选刻度：15 分钟 / 30 分钟 / 1 小时 / 2 小时。 */
function tickStepMinutes(spanMinutes: number): number {
  if (spanMinutes <= 120) return TICK_STEPS_MINUTES[0]
  if (spanMinutes <= 360) return TICK_STEPS_MINUTES[1]
  if (spanMinutes <= 24 * 60) return TICK_STEPS_MINUTES[2]
  return TICK_STEPS_MINUTES[3]
}

function tickTimes(fromMs: number, toMs: number): readonly number[] {
  const span = Math.max(1, toMs - fromMs)
  const step = tickStepMinutes(span / MINUTE_MS) * MINUTE_MS
  const ticks: number[] = []
  const first = Math.ceil(fromMs / step) * step
  for (let at = first; at <= toMs && ticks.length < 200; at += step) ticks.push(at)
  return ticks.length === 0 ? [fromMs] : ticks
}

/** 本地午夜的刻度；utcOffsetMinutes 与 formatClock 一致。 */
function dayTicks(fromMs: number, toMs: number, utcOffsetMinutes: number): readonly number[] {
  const offset = utcOffsetMinutes * MINUTE_MS
  const first = Math.ceil((fromMs + offset) / DAY_MS) * DAY_MS - offset
  const ticks: number[] = []
  for (let at = first; at <= toMs && ticks.length < 200; at += DAY_MS) ticks.push(at)
  return ticks.length === 0 ? [fromMs] : ticks
}

/** 天的刻度文字：M/D（按运行参数时区）。 */
function formatDay(at: number, utcOffsetMinutes: number): string {
  const local = new Date(at + utcOffsetMinutes * MINUTE_MS)
  return `${local.getUTCMonth() + 1}/${local.getUTCDate()}`
}

/** 预计完成：同一天只写 HH:MM，跨天补 M/D。 */
function formatEta(fromIso: string, toIso: string, utcOffsetMinutes: number): string {
  const offset = utcOffsetMinutes * MINUTE_MS
  const fromDay = Math.floor((Date.parse(fromIso) + offset) / DAY_MS)
  const toDay = Math.floor((Date.parse(toIso) + offset) / DAY_MS)
  const clock = formatClock(toIso, utcOffsetMinutes)
  return fromDay === toDay ? clock : `${formatDay(Date.parse(toIso), utcOffsetMinutes)} ${clock}`
}

function percentOf(at: number, fromMs: number, span: number): number {
  return ((at - fromMs) / span) * 100
}

function borderStyle(start: number, end: number, fromMs: number, span: number): CSSProperties {
  const left = percentOf(start, fromMs, span)
  const width = Math.max(0.4, percentOf(end, fromMs, span) - left)
  return { left: `${left}%`, width: `${width}%` }
}

/** 条后状态文字：放在整条（含 dashed 余量到 expectedEnd）之后；右边放不下放左侧，再放不下放条下方。 */
type NotePlacement = 'after' | 'before' | 'below'

interface NotePlacementInfo {
  readonly placement: NotePlacement
  readonly start: number
  readonly end: number
}

function placeNote(startPercent: number, endPercent: number, visibleRightPercent: number): NotePlacement {
  // 留出文字宽度（约 12% 的时间轴）；窄屏默认能看到的时间轴更短，按实际可视宽度算。
  if (endPercent <= visibleRightPercent - 12) return 'after'
  if (startPercent >= 14) return 'before'
  return 'below'
}

function noteStyle(placement: NotePlacement, startPercent: number, endPercent: number): CSSProperties {
  if (placement === 'after') return { left: `${Math.min(98, endPercent)}%` }
  if (placement === 'before') return { left: `${startPercent}%`, transform: 'translateX(-100%)' }
  return { left: `${Math.min(98, startPercent)}%` }
}

export interface PlanGanttProps {
  readonly data: PlanViewData
  readonly onFocusInbox?: (itemId: string) => void
  readonly headerSlot?: HTMLElement | null
}

export function PlanGantt({ data, onFocusInbox, headerSlot = null }: PlanGanttProps): ReactElement {
  const utcOffset = effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params.utcOffsetMinutes
  const [scale, setScale] = useState<GanttScale>('hour')
  const [fit, setFit] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [visibleRightPercent, setVisibleRightPercent] = useState(100)
  const layout = ganttLayout({
    now: data.now,
    features: data.features,
    tasks: data.tasks,
    assignments: data.assignments,
  })
  const fromMs = Date.parse(layout.from)
  const toMs = Date.parse(layout.to)
  const span = Math.max(1, toMs - fromMs)
  const dayEnabled = span >= DAY_MS
  const activeScale: GanttScale = scale === 'day' && dayEnabled ? 'day' : 'hour'
  const ticks = activeScale === 'day' ? dayTicks(fromMs, toMs, utcOffset) : tickTimes(fromMs, toMs)
  const groups = groupRows(data, layout.rows)
  const observations = new Map(data.observation.tasks.map((observation) => [observation.taskId, observation]))
  const nowPercent = percentOf(Date.parse(data.now), fromMs, span)
  const predecessors = taskPredecessors({ features: data.features, tasks: data.tasks })
  const successors = new Map<TaskId, TaskId[]>()
  for (const task of data.tasks) {
    for (const predecessor of predecessors.get(task.taskId) ?? []) {
      const list = successors.get(predecessor.taskId) ?? []
      list.push(task.taskId)
      successors.set(predecessor.taskId, list)
    }
  }
  const eta = formatEta(layout.from, layout.to, utcOffset)

  // 窄屏时间轴比可视区宽（520px 最小宽度）：量一下当前视口能看到时间轴的百分之多少，
  // 状态文字按这个可视右边界决定放右 / 左 / 下，避免像默认窄屏那样被裁在边上。
  useLayoutEffect(() => {
    const scroll = scrollRef.current
    if (scroll === null) return undefined
    const measure = (): void => {
      const labels = scroll.querySelector('.cwl-gantt-labels')?.getBoundingClientRect().width ?? 0
      const timeWidth = Math.max(1, scroll.scrollWidth - labels)
      const visibleWidth = Math.max(1, scroll.clientWidth - labels)
      const next = Math.min(100, (visibleWidth / timeWidth) * 100)
      setVisibleRightPercent((previous) => (Math.abs(previous - next) < 0.5 ? previous : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroll)
    return () => observer.disconnect()
  }, [activeScale, fit])

  const notePlacements = new Map<TaskId, NotePlacementInfo>()
  const criticalSet = new Set(data.criticalPath)
  for (const row of layout.rows) {
    if (row.bar === null) continue
    const hasPendingInbox = data.pendingInboxByTask.has(row.taskId)
    if (row.status !== 'blocked' && row.bar.kind !== 'cancelled' && !hasPendingInbox) continue
    const start = percentOf(Date.parse(row.bar.start), fromMs, span)
    const end = percentOf(Date.parse(row.expectedEnd ?? row.bar.end), fromMs, span)
    notePlacements.set(row.taskId, { placement: placeNote(start, end, visibleRightPercent), start, end })
  }

  const headerItems = (
    <>
      <span className="cwl-gantt-eta">
        预计完成 <span className="cwl-gantt-eta-value" data-testid="gantt-eta">{eta}</span>
      </span>
      <div className="cwl-gantt-controls" role="group" aria-label="时间刻度与视图缩放">
        <Button
          variant="secondary"
          className="cwl-btn cwl-gantt-scale-btn"
          testId="gantt-scale-hour"
          ariaPressed={activeScale === 'hour'}
          onClick={() => setScale('hour')}
        >
          小时
        </Button>
        <Button
          variant="secondary"
          className="cwl-btn cwl-gantt-scale-btn"
          testId="gantt-scale-day"
          ariaPressed={activeScale === 'day'}
          disabled={!dayEnabled}
          title={dayEnabled ? '按天刻度' : '跨度不足一天，不能按天'}
          onClick={() => setScale('day')}
        >
          天
        </Button>
        <Button
          variant="secondary"
          className="cwl-btn cwl-gantt-fit"
          testId="gantt-fit"
          ariaPressed={fit}
          onClick={() => setFit((value) => !value)}
        >
          适应
        </Button>
      </div>
    </>
  )

  return (
    <div
      className="cwl-gantt"
      data-testid="plan-gantt"
      data-scale={activeScale}
      data-fit={fit ? 'true' : undefined}
    >
      {headerSlot !== null ? createPortal(headerItems, headerSlot) : (
        <div className="cwl-gantt-head">{headerItems}</div>
      )}
      <div className="cwl-gantt-scroll" data-testid="gantt-scroll" ref={scrollRef}>
        <div className="cwl-gantt-inner" data-testid="gantt-inner">
          <div className="cwl-gantt-labels">
            <div className="cwl-gantt-axis-spacer">任务</div>
            {groups.map((group) => (
              <Fragment key={group.featureId}>
                <div className="cwl-gantt-group" title={group.title}>{group.title}</div>
                {group.rows.map((row) => {
                  const note = notePlacements.get(row.taskId)
                  const waiting = row.status === 'pending' || row.status === 'ready'
                  return (
                    <div
                      className="cwl-gantt-label"
                      data-testid={`gantt-label-${row.taskId}`}
                      data-note-below={note?.placement === 'below' ? 'true' : undefined}
                      data-waiting={waiting ? 'true' : undefined}
                      key={row.taskId}
                    >
                      <span className="cwl-gantt-id">{row.taskId}</span>
                      <span className="cwl-gantt-name" title={row.title}>{row.title}</span>
                    </div>
                  )
                })}
              </Fragment>
            ))}
          </div>
          <div className="cwl-gantt-time">
            <div className="cwl-gantt-grid" aria-hidden="true">
              <span className="cwl-gantt-gridline" style={{ left: '0%' }} />
              {ticks.map((tick) => {
                const left = percentOf(tick, fromMs, span)
                if (left <= 0.1 || left >= 99.9) return null
                return (
                  <span
                    className="cwl-gantt-gridline"
                    key={tick}
                    style={{ left: `${left}%` }}
                  />
                )
              })}
            </div>
            <div className="cwl-gantt-axis" data-testid="gantt-axis">
              {ticks.map((tick) => {
                const left = percentOf(tick, fromMs, span)
                if (left >= 93) return null
                if (left < nowPercent ? nowPercent - left < 6.5 : left - nowPercent < 3.5) return null
                return (
                  <span
                    className="cwl-gantt-tick"
                    key={tick}
                    style={{ left: `${left}%` }}
                  >
                    {activeScale === 'day'
                      ? formatDay(tick, utcOffset)
                      : formatClock(new Date(tick).toISOString(), utcOffset)}
                  </span>
                )
              })}
            </div>
            {groups.map((group) => (
              <Fragment key={group.featureId}>
                <div className="cwl-gantt-group" aria-hidden="true" />
                {group.rows.map((row) => {
                  const observation = observations.get(row.taskId)
                  const active = observation === undefined ? null : observation.activeMinutes
                  const predecessorsText = (predecessors.get(row.taskId) ?? [])
                    .map((predecessor) => predecessor.taskId)
                    .join('、') || '—'
                  const successorsText = (successors.get(row.taskId) ?? []).join('、') || '—'
                  const tip = row.bar === null
                    ? `${row.taskId} · ${TASK_STATUS_LABEL[row.status]}`
                    : `${row.taskId} · ${TASK_STATUS_LABEL[row.status]} · `
                      + `${formatClock(row.bar.start, utcOffset)}–${formatClock(row.bar.end, utcOffset)}`
                      + ` · 活跃 ${formatMinutes(active)}`
                      + ` · 前驱 ${predecessorsText} · 后继 ${successorsText}`
                  const note = notePlacements.get(row.taskId)
                  const isCritical = criticalSet.has(row.taskId)
                  return (
                    <div
                      className="cwl-gantt-track"
                      data-testid={`gantt-row-${row.taskId}`}
                      data-note-below={note?.placement === 'below' ? 'true' : undefined}
                      key={row.taskId}
                    >
                      {row.bar === null ? null : (
                        <span
                          className="cwl-gantt-slot"
                          style={borderStyle(
                            Date.parse(row.bar.start),
                            Date.parse(row.bar.end),
                            fromMs,
                            span,
                          )}
                        >
                          <Tooltip label={tip}>
                            <span
                              className={`cwl-gantt-bar cwl-gantt-bar-${row.bar.kind}`}
                              data-testid={`gantt-bar-${row.taskId}`}
                              data-kind={row.bar.kind}
                              data-start={row.bar.start}
                              data-end={row.bar.end}
                              data-expected-end={row.expectedEnd ?? undefined}
                              data-blocked={row.status === 'blocked' ? 'true' : undefined}
                              data-critical={isCritical ? 'true' : undefined}
                            />
                          </Tooltip>
                        </span>
                      )}
                      {row.bar?.kind === 'active' && row.expectedEnd !== null ? (
                        <span
                          className="cwl-gantt-rem"
                          data-critical={isCritical ? 'true' : undefined}
                          style={borderStyle(
                            Date.parse(row.bar.end),
                            Date.parse(row.expectedEnd),
                            fromMs,
                            span,
                          )}
                          aria-hidden="true"
                        />
                      ) : null}
                      {(() => {
                        if (row.bar === null || note === undefined) return null
                        const pendingInbox = data.pendingInboxByTask.get(row.taskId) ?? null
                        if (row.status === 'blocked') {
                          const text = pendingInbox !== null ? '受阻 · 待审核' : '受阻'
                          return pendingInbox !== null && onFocusInbox !== undefined ? (
                            <button
                              type="button"
                              className="cwl-gantt-note cwl-gantt-note-danger cwl-gantt-note-btn"
                              data-testid={`gantt-note-${row.taskId}`}
                              data-placement={note.placement}
                              style={noteStyle(note.placement, note.start, note.end)}
                              onClick={() => onFocusInbox(pendingInbox.itemId)}
                            >
                              {text}
                            </button>
                          ) : (
                            <span
                              className="cwl-gantt-note cwl-gantt-note-danger"
                              data-testid={`gantt-note-${row.taskId}`}
                              data-placement={note.placement}
                              style={noteStyle(note.placement, note.start, note.end)}
                            >
                              {text}
                            </span>
                          )
                        }
                        if (row.bar.kind === 'cancelled') {
                          return (
                            <span
                              className="cwl-gantt-note"
                              data-testid={`gantt-note-${row.taskId}`}
                              data-cancelled="true"
                              data-placement={note.placement}
                              style={noteStyle(note.placement, note.start, note.end)}
                            >
                              已取消
                            </span>
                          )
                        }
                        if (pendingInbox !== null) {
                          return onFocusInbox !== undefined ? (
                            <button
                              type="button"
                              className="cwl-gantt-note cwl-gantt-note-warn cwl-gantt-note-btn"
                              data-testid={`gantt-note-${row.taskId}`}
                              data-placement={note.placement}
                              style={noteStyle(note.placement, note.start, note.end)}
                              onClick={() => onFocusInbox(pendingInbox.itemId)}
                            >
                              待审核
                            </button>
                          ) : (
                            <span
                              className="cwl-gantt-note cwl-gantt-note-warn"
                              data-testid={`gantt-note-${row.taskId}`}
                              data-placement={note.placement}
                              style={noteStyle(note.placement, note.start, note.end)}
                            >
                              待审核
                            </span>
                          )
                        }
                        return null
                      })()}
                    </div>
                  )
                })}
              </Fragment>
            ))}
            <span
              className="cwl-gantt-now-badge"
              style={{
                left: `${nowPercent}%`,
                transform: nowPercent < 5 ? 'translateX(0)' : nowPercent > 95 ? 'translateX(-100%)' : 'translateX(-50%)',
              }}
              aria-hidden="true"
            >
              {formatClock(data.now, utcOffset)}
            </span>
            <span
              className="cwl-gantt-now"
              data-testid="gantt-now"
              style={{ left: `${nowPercent}%` }}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
      <div className="cwl-gantt-legend" data-testid="gantt-legend">
        {LEGEND.map((item) => (
          <span className="cwl-gantt-legend-item" key={item.kind}>
            <span className="cwl-gantt-legend-swatch" data-kind={item.kind} aria-hidden="true" />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  )
}
