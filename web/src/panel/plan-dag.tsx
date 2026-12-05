/**
 * DAG 视图（P3，Claude 写）：React Flow 引擎 + 我们自己的节点和 token；布局来自核心 dagLayout；
 * 选中节点时底部详情条显示单个任务的运行观测。
 *
 * 占位：T-0027 先把它挂进视图切换，Claude 在 dagLayout（T-0025）落地后补实现。props 是约定，不改。
 */
import type { ReactElement } from 'react'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import type { PlanViewData } from './plan-view-data.ts'

export interface PlanDagProps {
  readonly data: PlanViewData
}

export function PlanDag({ data }: PlanDagProps): ReactElement {
  return (
    <EmptyState className="cwl-empty" role="status" testId="plan-dag">
      DAG 视图建设中（{data.tasks.length} 个任务）
    </EmptyState>
  )
}
