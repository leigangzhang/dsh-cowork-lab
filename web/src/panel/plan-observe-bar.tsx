/**
 * 运行观测区（左下栏，对齐设计稿 Artboard 01）：
 * - 标题行：「运行观测 · 插件确定性采集，不唤醒主会话」
 * - 四张瓦片（宽屏 4 列、窄屏 2 列）：并发（+ 进度条）、token（+ SVG 折线）、完成与轮换线、健康与待审核。
 * - 按 Feature 时间线：每个 Feature 一行色段条 + 贯穿全图的「现在」竖线 + 底部时间轴。
 * - 底部一行精简指标保留全部 `observe-*` testId，兼容所有既有自动化断言。
 */
import type { ReactElement } from 'react'
import { DEFAULT_RUN_PARAMS, type RunParams } from '../../../src/protocol/index.ts'
import { effectiveRunParams, ganttLayout } from '../../../src/core/index.ts'
import { formatClock, formatMinutes, formatTokens, type PlanViewData } from './plan-view-data.ts'

export interface PlanObserveBarProps {
  readonly data: PlanViewData
  readonly projectDefaults?: RunParams
  /** 当前计划下未处理收件箱数量（用于健康瓦片）。 */
  readonly pendingInboxCount?: number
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

export function PlanObserveBar({
  data,
  projectDefaults = DEFAULT_RUN_PARAMS,
  pendingInboxCount = 0,
}: PlanObserveBarProps): ReactElement {
  const { observation, plan } = data
  const { counts } = observation
  const { params } = effectiveRunParams(projectDefaults, plan)
  const utcOffset = params.utcOffsetMinutes
  const maxActive = Math.max(1, params.maxActiveTopics)
  const activePct = Math.min(100, Math.round((counts.active / maxActive) * 100))

  const tokenBudget = plan.budgets.tokens
  const tokenPct = tokenBudget !== null && tokenBudget > 0
    ? Math.min(100, Math.round((observation.tokensUsed / tokenBudget) * 100))
    : observation.tokensEstimated > 0
      ? Math.min(100, Math.round((observation.tokensUsed / observation.tokensEstimated) * 100))
      : 0
  const sparkPath = buildSparkline(data)
  const softK = Math.round(params.rotation.softTokens / 1000)
  const healthyCount = counts.active + counts.review + counts.done

  // 按 Feature 时间线：复用核心 ganttLayout，保证与甘特图完全一致。
  const gantt = ganttLayout({
    now: data.now,
    features: data.features,
    tasks: data.tasks,
    assignments: data.assignments,
  })
  const fromMs = Date.parse(gantt.from)
  const toMs = Date.parse(gantt.to)
  const span = Math.max(1, toMs - fromMs)
  const nowMs = Date.parse(data.now)
  const nowPct = Math.min(100, Math.max(0, ((nowMs - fromMs) / span) * 100))
  const midMs = fromMs + span / 2

  const rowsByFeature = new Map<string, typeof gantt.rows[number][]>()
  for (const row of gantt.rows) {
    const list = rowsByFeature.get(row.featureId) ?? []
    list.push(row)
    rowsByFeature.set(row.featureId, list)
  }

  return (
    <section className="cwl-obs-section" data-testid="plan-observe-section" aria-label="运行观测">
      <header className="cwl-obs-head">
        <h3 className="cwl-obs-title">运行观测</h3>
        <span className="cwl-obs-subtitle">· 插件确定性采集，不唤醒主会话</span>
      </header>

      <div className="cwl-obs-grid">
        <div className="cwl-obs-tile" data-testid="obs-tile-concurrency">
          <span className="cwl-obs-tile-label">并发</span>
          <span className="cwl-obs-tile-val">{counts.active} / {maxActive}</span>
          <div className="cwl-obs-bar-track" aria-hidden="true">
            <div className="cwl-obs-bar-fill" style={{ width: `${activePct}%` }} />
          </div>
        </div>

        <div className="cwl-obs-tile" data-testid="obs-tile-tokens">
          <span className="cwl-obs-tile-label">
            token{tokenBudget !== null ? ' · 预算' : ' · 预计'}
          </span>
          <span className="cwl-obs-tile-val">
            {tokenPct}%
            <span className="cwl-obs-tile-sub"> {formatTokens(observation.tokensUsed)}</span>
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
          <span className="cwl-obs-tile-label">完成进度</span>
          <span className="cwl-obs-tile-val">
            {counts.done} / {counts.total}
            <span className="cwl-obs-tile-sub"> {formatMinutes(observation.activeMinutes)}</span>
          </span>
          <span className="cwl-obs-tile-meta">轮换线 {softK}k · 待开工 {counts.waiting}</span>
        </div>

        <div className="cwl-obs-tile" data-testid="obs-tile-health">
          <span className="cwl-obs-tile-label">健康</span>
          <span className="cwl-obs-tile-health">
            正常 {healthyCount}
            {counts.attention > 0 ? (
              <>
                {' · '}
                <span className="cwl-obs-warn">异常 {counts.attention}</span>
              </>
            ) : null}
          </span>
          <span className="cwl-obs-tile-meta">
            {pendingInboxCount > 0 ? `待审核 ${pendingInboxCount} 项` : '无挂起审核'}
          </span>
        </div>
      </div>

      {data.features.length > 0 ? (
        <div className="cwl-obs-timeline" data-testid="obs-timeline" aria-label="按主题时间线">
          {data.features.map((feature) => {
            const featureRows = rowsByFeature.get(feature.featureId) ?? []
            return (
              <div className="cwl-obs-tl-row" key={feature.featureId}>
                <span className="cwl-obs-tl-name" title={feature.title}>{feature.title}</span>
                <div className="cwl-obs-tl-track">
                  {featureRows.map((row) => {
                    if (row.bar === null) return null
                    const s = Math.max(fromMs, Date.parse(row.bar.start))
                    const e = Math.min(toMs, Date.parse(row.bar.end))
                    const left = ((s - fromMs) / span) * 100
                    const width = Math.max(1.2, ((e - s) / span) * 100)
                    const tone = row.status === 'blocked'
                      ? 'danger'
                      : row.status === 'suspect' || row.status === 'replanning'
                        ? 'warn'
                        : row.bar.kind === 'done'
                          ? 'ok'
                          : row.bar.kind === 'active'
                            ? 'accent'
                            : 'muted'
                    return (
                      <span
                        key={row.taskId}
                        className="cwl-obs-tl-seg"
                        data-tone={tone}
                        title={`${row.taskId} ${row.title}`}
                        style={{ left: `${left}%`, width: `${width}%` }}
                      />
                    )
                  })}
                  <span className="cwl-obs-tl-now" style={{ left: `${nowPct}%` }} aria-hidden="true" />
                </div>
              </div>
            )
          })}
          <div className="cwl-obs-tl-axis">
            <span>{formatClock(gantt.from, utcOffset)}</span>
            <span>{formatClock(new Date(midMs).toISOString(), utcOffset)}</span>
            <span className="cwl-obs-tl-axis-now">现在 {formatClock(data.now, utcOffset)}</span>
            <span>{formatClock(gantt.to, utcOffset)}</span>
          </div>
        </div>
      ) : null}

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
