/**
 * 运行观测条（T-0027）：计划页三种视图共用的一行数字，全部来自 PlanViewData.observation。
 *
 * 进行中 / 待开工 / 评审中 / 需处理 / 完成 x / 总数；token 已用 / 预计；活跃耗时。
 * 窄屏靠 CSS 换行，不横向撑宽面板。
 */
import type { ReactElement } from 'react'
import { formatMinutes, formatTokens, type PlanViewData } from './plan-view-data.ts'

interface ObserveItem {
  readonly key: string
  readonly label: string
  readonly value: string
}

export interface PlanObserveBarProps {
  readonly observation: PlanViewData['observation']
}

export function PlanObserveBar({ observation }: PlanObserveBarProps): ReactElement {
  const { counts } = observation
  const items: readonly ObserveItem[] = [
    { key: 'active', label: '进行中', value: String(counts.active) },
    { key: 'waiting', label: '待开工', value: String(counts.waiting) },
    { key: 'review', label: '评审中', value: String(counts.review) },
    { key: 'attention', label: '需处理', value: String(counts.attention) },
    { key: 'done', label: '完成', value: `${counts.done} / ${counts.total}` },
    { key: 'tokens', label: 'token', value: `${formatTokens(observation.tokensUsed)} / ${formatTokens(observation.tokensEstimated)}` },
    { key: 'minutes', label: '活跃耗时', value: formatMinutes(observation.activeMinutes) },
  ]

  return (
    <dl className="cwl-observe" data-testid="plan-observe-bar" aria-label="运行观测">
      {items.map((item) => (
        <div className="cwl-observe-item" data-testid={`observe-${item.key}`} key={item.key}>
          <dt className="cwl-observe-label">{item.label}</dt>
          <dd className="cwl-observe-value">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
