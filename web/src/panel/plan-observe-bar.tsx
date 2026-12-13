/**
 * 运行观测区（左下栏，对齐设计稿 Main 画板）：
 * - 标题行：「运行观测 · 插件确定性采集，不唤醒主会话」
 * - 四张瓦片（宽屏 4 列、窄屏 2 列）：并发（+ 进度条）、token 近 1 小时（+ 折线）、
 *   上下文最高与轮换、健康与审批挂起。
 * - 按主题时间线：每个主题一行色段条（运行 / 空闲 / 阻塞 / 等审批）+ 贯穿全图的「现在」竖线 + 时间轴。
 * - 底部一行精简指标保留全部 `observe-*` testId，兼容所有既有自动化断言。
 */
import type { ReactElement } from 'react'
import { DEFAULT_RUN_PARAMS, type RunParams, type RuntimeView } from '../../../src/protocol/index.ts'
import { effectiveRunParams, ganttLayout } from '../../../src/core/index.ts'
import { formatClock, formatMinutes, formatTokens, type PlanViewData } from './plan-view-data.ts'

export interface PlanObserveBarProps {
  readonly data: PlanViewData
  readonly projectDefaults?: RunParams
  /** 当前计划下未处理收件箱数量（用于健康瓦片）。 */
  readonly pendingInboxCount?: number
  /** P8 运行态：并发、上下文最高、轮换次数、审批挂起（GET /runtime）。没有时退回本地投影。 */
  readonly runtime?: RuntimeView | null
}

/** 用各任务的 token 分布生成轻量 sparkline 路径（纯确定性，无随机）。 */
function buildSparkline(data: PlanViewData): string {
  const values = data.observation.tasks.map((t) => Math.max(0, t.tokens ?? Math.round(t.estimateTokens * 0.25)))
  const points = values.length >= 2 ? values : [0, ...values, 0]
  const max = Math.max(1, ...points)
  return points
    .map((v, i) => {
      const x = (i / Math.max(1, points.length - 1)) * 120
      const y = 16 - (v / max) * 12
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

function tokenSparkline(data: PlanViewData): string {
  const buckets = data.timeline?.tokenBuckets ?? []
  if (buckets.length < 2) return buildSparkline(data)
  const now = Date.parse(data.now)
  const recent = buckets.filter((bucket) => Date.parse(bucket.from) >= now - 60 * 60_000)
  const points = recent.length >= 2 ? recent : buckets
  const max = Math.max(1, ...points.map((bucket) => bucket.tokens))
  return points
    .map((bucket, index) => {
      const x = (index / Math.max(1, points.length - 1)) * 120
      const y = 16 - (bucket.tokens / max) * 12
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

export function PlanObserveBar({
  data,
  projectDefaults = DEFAULT_RUN_PARAMS,
  runtime = null,
}: PlanObserveBarProps): ReactElement {
  const { observation, plan } = data
  const { counts } = observation
  const { params } = effectiveRunParams(projectDefaults, plan)
  const utcOffset = params.utcOffsetMinutes
  const maxActive = Math.max(1, params.maxActiveTopics)
  const inFlight = runtime?.health.normal ?? counts.active
  const activePct = Math.min(100, Math.round((inFlight / maxActive) * 100))

  const tokenBudget = plan.budgets.tokens
  const tokenPct = tokenBudget !== null && tokenBudget > 0
    ? Math.min(100, Math.round((observation.tokensUsed / tokenBudget) * 100))
    : observation.tokensEstimated > 0
      ? Math.min(100, Math.round((observation.tokensUsed / observation.tokensEstimated) * 100))
      : 0
  const sparkPath = tokenSparkline(data)
  const softK = Math.round(params.rotation.softTokens / 1000)
  const healthyCount = counts.active + counts.review + counts.done
  const suspectCount = runtime?.health.suspect ?? 0
  const awaiting = runtime?.health.awaitingApproval ?? 0
  const awaitingSince = runtime?.health.oldestApprovalSince ?? null
  const awaitingMinutes = awaitingSince === null
    ? null
    : Math.max(0, Math.round((Date.parse(data.now) - Date.parse(awaitingSince)) / 60_000))

  const topicTitle = (topicId: string): string => {
    const fromRuntime = runtime?.topics.find((topic) => topic.topicId === topicId)
    if (fromRuntime !== undefined) return fromRuntime.title
    for (const topic of data.topicByFeature.values()) {
      if (topic.topicId === topicId) return topic.title
    }
    return topicId
  }
  const maxTopic = runtime?.maxContext === null || runtime?.maxContext === undefined
    ? null
    : {
        pct: Math.round((runtime.maxContext.tokens / runtime.maxContext.window) * 100),
        title: topicTitle(runtime.maxContext.topicId),
      }

  // 时间线窗口：最早开工所在整点起算，到「现在」之后的整点（设计稿 18:00–20:00）。
  const dispatched = data.assignments
    .map((assignment) => assignment.dispatchedAt)
    .filter((value): value is string => value !== null)
  const nowMs = Date.parse(data.now)
  const earliest = dispatched.length === 0 ? nowMs - 60 * 60_000 : Math.min(...dispatched.map((value) => Date.parse(value)))
  const fromMs = Math.floor(earliest / 3_600_000) * 3_600_000
  const toMs = Math.max(
    Math.floor(nowMs / 3_600_000) * 3_600_000 + 3_600_000,
    fromMs + 60 * 60_000,
  )
  const span = Math.max(1, toMs - fromMs)
  const nowPct = Math.min(100, Math.max(0, ((nowMs - fromMs) / span) * 100))
  const midMs = fromMs + span / 2
  const pctOf = (ms: number): number => Math.min(100, Math.max(0, ((ms - fromMs) / span) * 100))

  const gantt = ganttLayout({
    now: data.now,
    features: data.features,
    tasks: data.tasks,
    assignments: data.assignments,
  })
  const rowsByFeature = new Map<string, typeof gantt.rows[number][]>()
  for (const row of gantt.rows) {
    const list = rowsByFeature.get(row.featureId) ?? []
    list.push(row)
    rowsByFeature.set(row.featureId, list)
  }

  const timeline = data.timeline !== null && data.timeline.lanes.length > 0 ? (
    <div className="cwl-obs-timeline" data-testid="obs-timeline" aria-label="按主题时间线">
      {data.timeline.lanes.map((lane) => (
        <div className="cwl-obs-tl-row" key={lane.topicId}>
          <span className="cwl-obs-tl-name" title={topicTitle(lane.topicId)}>{topicTitle(lane.topicId)}</span>
          <div className="cwl-obs-tl-track">
            {lane.segments.map((segment, index) => {
              const start = Math.max(fromMs, Date.parse(segment.from))
              const end = Math.min(nowMs, segment.to === null ? nowMs : Date.parse(segment.to))
              if (end <= fromMs || start >= toMs || end <= start) return null
              return (
                <span
                  key={`${segment.from}-${index}`}
                  className="cwl-obs-tl-seg"
                  data-tone={segment.kind}
                  style={{ left: `${pctOf(start)}%`, width: `${Math.max(0.4, pctOf(end) - pctOf(start))}%` }}
                />
              )
            })}
            <span className="cwl-obs-tl-now" style={{ left: `${nowPct}%` }} aria-hidden="true" />
          </div>
        </div>
      ))}
      <div className="cwl-obs-tl-axis">
        <span>{formatClock(new Date(fromMs).toISOString(), utcOffset)}</span>
        <span>{formatClock(new Date(fromMs + 30 * 60_000).toISOString(), utcOffset)}</span>
        <span>{formatClock(new Date(midMs).toISOString(), utcOffset)}</span>
        <span className="cwl-obs-tl-axis-now">现在 {formatClock(data.now, utcOffset)}</span>
        <span>{formatClock(new Date(toMs).toISOString(), utcOffset)}</span>
      </div>
    </div>
  ) : data.features.length > 0 ? (
    <div className="cwl-obs-timeline" data-testid="obs-timeline" aria-label="按主题时间线">
      {data.features.map((feature) => {
        const featureRows = rowsByFeature.get(feature.featureId) ?? []
        return (
          <div className="cwl-obs-tl-row" key={feature.featureId}>
            <span className="cwl-obs-tl-name" title={feature.title}>{feature.title}</span>
            <div className="cwl-obs-tl-track">
              {featureRows.map((row) => {
                if (row.bar === null) return null
                const start = Math.max(fromMs, Date.parse(row.bar.start))
                const end = Math.min(nowMs, Date.parse(row.bar.end))
                const tone = row.status === 'blocked'
                  ? 'blocked'
                  : row.status === 'suspect' || row.status === 'replanning'
                    ? 'suspect'
                    : row.bar.kind === 'done'
                      ? 'done'
                      : row.bar.kind === 'active'
                        ? 'running'
                        : 'idle'
                return (
                  <span
                    key={row.taskId}
                    className="cwl-obs-tl-seg"
                    data-tone={tone}
                    title={`${row.taskId} ${row.title}`}
                    style={{ left: `${pctOf(start)}%`, width: `${Math.max(0.4, pctOf(end) - pctOf(start))}%` }}
                  />
                )
              })}
              <span className="cwl-obs-tl-now" style={{ left: `${nowPct}%` }} aria-hidden="true" />
            </div>
          </div>
        )
      })}
      <div className="cwl-obs-tl-axis">
        <span>{formatClock(new Date(fromMs).toISOString(), utcOffset)}</span>
        <span>{formatClock(new Date(fromMs + 30 * 60_000).toISOString(), utcOffset)}</span>
        <span>{formatClock(new Date(midMs).toISOString(), utcOffset)}</span>
        <span className="cwl-obs-tl-axis-now">现在 {formatClock(data.now, utcOffset)}</span>
        <span>{formatClock(new Date(toMs).toISOString(), utcOffset)}</span>
      </div>
    </div>
  ) : null

  return (
    <section className="cwl-obs-section" data-testid="plan-observe-section" aria-label="运行观测">
      <header className="cwl-obs-head">
        <h3 className="cwl-obs-title">运行观测</h3>
        <span className="cwl-obs-subtitle">· 插件确定性采集，不唤醒主会话</span>
      </header>

      <div className="cwl-obs-grid">
        <div className="cwl-obs-tile" data-testid="obs-tile-concurrency">
          <span className="cwl-obs-tile-label">并发</span>
          <span className="cwl-obs-tile-val">{inFlight} / {maxActive}</span>
          <div className="cwl-obs-bar-track" aria-hidden="true">
            <div className="cwl-obs-bar-fill" style={{ width: `${activePct}%` }} />
          </div>
        </div>

        <div className="cwl-obs-tile" data-testid="obs-tile-tokens">
          <span className="cwl-obs-tile-label">token · 近 1 小时</span>
          <span className="cwl-obs-tile-val">
            {tokenPct}%
            <span className="cwl-obs-tile-sub"> 预算</span>
          </span>
          <svg
            className="cwl-obs-spark"
            viewBox="0 0 120 18"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d={sparkPath} />
          </svg>
        </div>

        <div className="cwl-obs-tile" data-testid="obs-tile-rotation">
          <span className="cwl-obs-tile-label">上下文最高</span>
          <span className="cwl-obs-tile-val">
            {maxTopic === null ? '—' : `${maxTopic.pct}%`}
            {maxTopic === null ? null : <span className="cwl-obs-tile-sub"> {maxTopic.title}</span>}
          </span>
          <span className="cwl-obs-tile-meta">轮换线 {softK}k · 已轮换 {runtime?.rotations ?? 0} 次</span>
        </div>

        <div className="cwl-obs-tile" data-testid="obs-tile-health">
          <span className="cwl-obs-tile-label">健康</span>
          <span className="cwl-obs-tile-health">
            正常 {healthyCount}
            {suspectCount > 0 ? (
              <>
                {' · '}
                <span className="cwl-obs-warn">可疑 {suspectCount}</span>
              </>
            ) : null}
          </span>
          <span className="cwl-obs-tile-meta">
            {awaiting > 0
              ? `审批挂起 ${awaiting}${awaitingMinutes === null ? '' : ` · ${awaitingMinutes} 分钟`}`
              : '无挂起审核'}
          </span>
        </div>
      </div>

      {timeline}

      <dl className="cwl-observe" data-testid="plan-observe-bar" aria-label="运行观测明细">
        <div className="cwl-observe-item" data-testid="observe-active">
          <dt className="cwl-observe-label">进行中</dt>
          <dd className="cwl-observe-value">{counts.active}</dd>
        </div>
        <div className="cwl-observe-item" data-testid="observe-waiting">
          <dt className="cwl-observe-label">待开工</dt>
          <dd className="cwl-observe-value">{counts.waiting}</dd>
        </div>
        <div className="cwl-observe-item" data-testid="observe-review">
          <dt className="cwl-observe-label">评审中</dt>
          <dd className="cwl-observe-value">{counts.review}</dd>
        </div>
        <div className="cwl-observe-item" data-testid="observe-attention">
          <dt className="cwl-observe-label">需处理</dt>
          <dd className="cwl-observe-value">{counts.attention}</dd>
        </div>
        <div className="cwl-observe-item" data-testid="observe-done">
          <dt className="cwl-observe-label">完成</dt>
          <dd className="cwl-observe-value">{counts.done} / {counts.total}</dd>
        </div>
        <div className="cwl-observe-item" data-testid="observe-tokens">
          <dt className="cwl-observe-label">token</dt>
          <dd className="cwl-observe-value">
            {formatTokens(observation.tokensUsed)} / {formatTokens(observation.tokensEstimated)}
          </dd>
        </div>
        <div className="cwl-observe-item" data-testid="observe-minutes">
          <dt className="cwl-observe-label">活跃耗时</dt>
          <dd className="cwl-observe-value">{formatMinutes(observation.activeMinutes)}</dd>
        </div>
      </dl>
    </section>
  )
}
