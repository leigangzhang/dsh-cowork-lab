/**
 * 甘特视图（T-0028）：计划页「甘特」标签，数据来自核心 ganttLayout。
 *
 * - 左侧任务列按 Feature 分组（任务号 + 标题），右侧时间轴从 layout.from 到 layout.to；
 *   刻度按跨度取 15 分钟 / 30 分钟 / 1 小时 / 2 小时，文字用 formatClock。
 * - 条按 bar.kind：done 实心（ok）、active 实心（accent）+ 到 expectedEnd 的虚线余量、
 *   estimated 只描边（muted）、cancelled 浅色并带删除线标签；bar 为 null 的行只留标题。
 * - 一条竖线标出现在（PlanViewData.now）；悬停条显示任务号、状态、开始–结束、活跃耗时。
 * - 窄面板：任务列收窄到任务号，时间轴横向滚动，标签列吸在左边。
 */
import { Fragment, type CSSProperties, type ReactElement } from 'react'
import { DEFAULT_RUN_PARAMS } from '../../../src/protocol/index.ts'
import { effectiveRunParams, ganttLayout, type GanttRow } from '../../../src/core/index.ts'
import { Tooltip } from '../shared/ui/tooltip.tsx'
import {
  formatClock,
  formatMinutes,
  TASK_STATUS_LABEL,
  type PlanViewData,
} from './plan-view-data.ts'

const MINUTE_MS = 60_000
const TICK_STEPS_MINUTES = [15, 30, 60, 120] as const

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

function percentOf(at: number, fromMs: number, span: number): number {
  return ((at - fromMs) / span) * 100
}

function borderStyle(start: number, end: number, fromMs: number, span: number): CSSProperties {
  const left = percentOf(start, fromMs, span)
  const width = Math.max(0.4, percentOf(end, fromMs, span) - left)
  return { left: `${left}%`, width: `${width}%` }
}

export interface PlanGanttProps {
  readonly data: PlanViewData
}

export function PlanGantt({ data }: PlanGanttProps): ReactElement {
  const utcOffset = effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params.utcOffsetMinutes
  const layout = ganttLayout({
    now: data.now,
    features: data.features,
    tasks: data.tasks,
    assignments: data.assignments,
  })
  const fromMs = Date.parse(layout.from)
  const toMs = Date.parse(layout.to)
  const span = Math.max(1, toMs - fromMs)
  const ticks = tickTimes(fromMs, toMs)
  const groups = groupRows(data, layout.rows)
  const observations = new Map(data.observation.tasks.map((observation) => [observation.taskId, observation]))
  const nowPercent = percentOf(Date.parse(data.now), fromMs, span)

  return (
    <div className="cwl-gantt" data-testid="plan-gantt">
      <div className="cwl-gantt-scroll">
        <div className="cwl-gantt-inner" data-testid="gantt-inner">
          <div className="cwl-gantt-labels">
            <div className="cwl-gantt-axis-spacer" />
            {groups.map((group) => (
              <Fragment key={group.featureId}>
                <div className="cwl-gantt-group" title={group.title}>{group.title}</div>
                {group.rows.map((row) => (
                  <div className="cwl-gantt-label" data-testid={`gantt-label-${row.taskId}`} key={row.taskId}>
                    <span className="cwl-gantt-id">{row.taskId}</span>
                    <span className="cwl-gantt-name" title={row.title}>{row.title}</span>
                  </div>
                ))}
              </Fragment>
            ))}
          </div>
          <div className="cwl-gantt-time">
            <div className="cwl-gantt-axis" data-testid="gantt-axis">
              {ticks.map((tick) => {
                const left = percentOf(tick, fromMs, span)
                const anchor = left < 5 ? 'translateX(0)' : left > 95 ? 'translateX(-100%)' : 'translateX(-50%)'
                return (
                  <span
                    className="cwl-gantt-tick"
                    key={tick}
                    style={{ left: `${left}%`, transform: anchor }}
                  >
                    {formatClock(new Date(tick).toISOString(), utcOffset)}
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
                  const tip = row.bar === null
                    ? `${row.taskId} · ${TASK_STATUS_LABEL[row.status]}`
                    : `${row.taskId} · ${TASK_STATUS_LABEL[row.status]} · `
                      + `${formatClock(row.bar.start, utcOffset)}–${formatClock(row.bar.end, utcOffset)}`
                      + ` · 活跃 ${formatMinutes(active)}`
                  return (
                    <div className="cwl-gantt-track" data-testid={`gantt-row-${row.taskId}`} key={row.taskId}>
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
                            />
                          </Tooltip>
                        </span>
                      )}
                      {row.bar?.kind === 'active' && row.expectedEnd !== null ? (
                        <span
                          className="cwl-gantt-rem"
                          style={borderStyle(
                            Date.parse(row.bar.end),
                            Date.parse(row.expectedEnd),
                            fromMs,
                            span,
                          )}
                          aria-hidden="true"
                        />
                      ) : null}
                      {row.bar?.kind === 'cancelled' ? (
                        <span
                          className="cwl-gantt-note"
                          style={{ left: `${Math.min(92, percentOf(Date.parse(row.bar.end), fromMs, span) + 0.5)}%` }}
                        >
                          已取消
                        </span>
                      ) : null}
                    </div>
                  )
                })}
              </Fragment>
            ))}
            <span
              className="cwl-gantt-now"
              data-testid="gantt-now"
              style={{ left: `${nowPercent}%` }}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
