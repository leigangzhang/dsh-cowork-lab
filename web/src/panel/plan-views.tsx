/**
 * 计划视图容器（T-0027；按设计稿 PlanList / PlanGantt / PlanDag 对齐）：
 * - 单行头部：标题「计划 v<rev> · <goal>」+ 分段切换 [DAG | 列表 | 甘特] + 当前视图的头部扩展槽（搜索/分组、预计完成/刻度等）。
 * - 下方：DAG（默认）/ 列表 / 甘特；运行观测区独立在计划卡片下方（左下栏），对齐设计稿四栏结构。
 */
import { useState, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { PlanDag } from './plan-dag.tsx'
import { PlanGantt } from './plan-gantt.tsx'
import { PlanList } from './plan-list.tsx'
import type { PlanViewData, PlanViewId } from './plan-view-data.ts'

/** 设计稿顺序：DAG（默认） | 列表 | 甘特。 */
const SEGMENT_VIEWS: ReadonlyArray<{ readonly id: PlanViewId; readonly label: string }> = [
  { id: 'dag', label: 'DAG' },
  { id: 'list', label: '列表' },
  { id: 'gantt', label: '甘特' },
]

export interface PlanViewsProps {
  readonly data: PlanViewData
  /** P5：DAG 补丁预览里的批准 / 驳回，走收件箱同一个操作（apply_patch / reject_patch）。 */
  readonly onResolveInbox?: (itemId: string, actionId: string) => void
  /** P7：从工作室 / 主题 / 收件箱跳来时要选中的任务。 */
  readonly focusTaskId?: string | null
  readonly focusNonce?: number
  /** P7：列表 / 甘特 / DAG 里的「收件箱」入口，聚焦并展开对应条目。 */
  readonly onFocusInbox?: (itemId: string) => void
}

export function PlanViews({
  data,
  onResolveInbox,
  focusTaskId = null,
  focusNonce = 0,
  onFocusInbox,
}: PlanViewsProps): ReactElement {
  const [view, setView] = useState<PlanViewId>('dag')
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null)

  return (
    <section className="cwl-plan-quad" data-testid="plan-views" aria-label="计划视图">
      <header className="cwl-plan-head">
        <h1 className="cwl-plan-title" title={data.plan.goal}>
          计划 v{data.plan.rev} · {data.plan.goal}
        </h1>
        <div className="cwl-plan-seg" role="tablist" aria-label="计划视图">
          {SEGMENT_VIEWS.map((item) => (
            <Button
              key={item.id}
              role="tab"
              className="cwl-plan-seg-btn"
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
        <div className="cwl-plan-head-extra" ref={setHeaderSlot} />
      </header>
      <div
        className="cwl-plan-view"
        id={`plan-view-${view}`}
        role="tabpanel"
        data-testid={`plan-view-${view}`}
      >
        {view === 'list' ? (
          <PlanList
            data={data}
            focusTaskId={focusTaskId}
            focusNonce={focusNonce}
            onFocusInbox={onFocusInbox}
            headerSlot={headerSlot}
          />
        ) : null}
        {view === 'gantt' ? (
          <PlanGantt
            data={data}
            onFocusInbox={onFocusInbox}
            headerSlot={headerSlot}
          />
        ) : null}
        {view === 'dag' ? (
          <PlanDag
            data={data}
            onResolveInbox={onResolveInbox}
            focusTaskId={focusTaskId}
            focusNonce={focusNonce}
            onFocusInbox={onFocusInbox}
            headerSlot={headerSlot}
          />
        ) : null}
      </div>
    </section>
  )
}
