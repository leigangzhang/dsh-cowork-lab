/**
 * 计划视图容器（T-0027）：收件箱下方、运行参数卡片上方。
 *
 * 标题行「计划」+ 计划目标，下面是运行观测条，再下面是从 PLAN_VIEWS 来的下划线标签。
 * 默认列表；甘特在 T-0028 之前是空状态；DAG 渲染 Claude 写的 PlanDag（props 不变）。
 */
import { useState, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { Card } from '../shared/ui/card.tsx'
import { PlanDag } from './plan-dag.tsx'
import { PlanList } from './plan-list.tsx'
import { PlanObserveBar } from './plan-observe-bar.tsx'
import { PLAN_VIEWS, type PlanViewData, type PlanViewId } from './plan-view-data.ts'

export interface PlanViewsProps {
  readonly data: PlanViewData
}

export function PlanViews({ data }: PlanViewsProps): ReactElement {
  const [view, setView] = useState<PlanViewId>('list')

  return (
    <Card as="article" className="cwl-card cwl-plan-card" testId="plan-views">
      <header className="cwl-plan-head">
        <span className="cwl-plan-title">计划</span>
        <span className="cwl-plan-goal" title={data.plan.goal}>{data.plan.goal}</span>
      </header>
      <PlanObserveBar observation={data.observation} />
      <div className="cwl-plan-tabs" role="tablist" aria-label="计划视图">
        {PLAN_VIEWS.map((item) => (
          <Button
            key={item.id}
            role="tab"
            className="cwl-plan-tab"
            variant="ghost"
            testId={`plan-view-tab-${item.id}`}
            ariaSelected={view === item.id}
            ariaControls={`plan-view-${item.id}`}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div
        className="cwl-plan-view"
        id={`plan-view-${view}`}
        role="tabpanel"
        data-testid={`plan-view-${view}`}
      >
        {view === 'list' ? <PlanList data={data} /> : null}
        {view === 'gantt' ? (
          <p className="cwl-plan-empty" data-testid="plan-gantt-placeholder">
            甘特视图稍后接入。
          </p>
        ) : null}
        {view === 'dag' ? <PlanDag data={data} /> : null}
      </div>
    </Card>
  )
}
