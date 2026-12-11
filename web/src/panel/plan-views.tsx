/**
 * 计划视图容器（T-0027；P7 按设计稿 Artboard 01 重构）：
 * - 左上栏主卡片：标题行「计划 v<rev> · <goal>」+「规划器 · <autonomy>」徽标 + 右侧分段切换 [DAG | 列表 | 甘特]。
 * - 副行：关键路径 + 预计完成时间；有待审补丁时显示提示标记。
 * - 下方：DAG（默认）/ 列表 / 甘特；运行观测区独立在计划卡片下方（左下栏），对齐设计稿四栏结构。
 */
import { useState, type ReactElement } from 'react'
import { DEFAULT_RUN_PARAMS, type Autonomy } from '../../../src/protocol/index.ts'
import { effectiveRunParams } from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { PlanDag } from './plan-dag.tsx'
import { PlanGantt } from './plan-gantt.tsx'
import { PlanList } from './plan-list.tsx'
import { formatClock, type PlanViewData, type PlanViewId } from './plan-view-data.ts'

const AUTONOMY_TAG: Readonly<Record<Autonomy, string>> = {
  manual: '手动确认',
  'auto-low': 'auto-low',
  auto: '全自动',
}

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
  const utcOffset = effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params.utcOffsetMinutes
  const etaText = data.estimatedFinishAt === null ? null : formatClock(data.estimatedFinishAt, utcOffset)

  return (
    <section className="cwl-plan-quad" data-testid="plan-views" aria-label="计划视图">
      <header className="cwl-plan-head">
        <div className="cwl-plan-head-left">
          <span className="cwl-plan-title">计划 v{data.plan.rev}</span>
          <span className="cwl-plan-sep" aria-hidden="true">·</span>
          <span className="cwl-plan-goal" title={data.plan.goal}>{data.plan.goal}</span>
          <Chip className="cwl-chip cwl-plan-autonomy" tone="neutral" testId="plan-autonomy-chip">
            规划器 · {AUTONOMY_TAG[data.plan.autonomy]}
          </Chip>
        </div>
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
      </header>
      {data.criticalPath.length > 0 || etaText !== null || data.proposal !== null ? (
        <div className="cwl-plan-subhead" data-testid="plan-subhead">
          {data.criticalPath.length > 0 ? (
            <span className="cwl-plan-cp" data-testid="plan-critical-path">
              关键路径 {data.criticalPath.join(' → ')}
            </span>
          ) : null}
          {etaText !== null ? (
            <span className="cwl-plan-eta" data-testid="plan-eta">
              · 预计 {etaText} 完成
            </span>
          ) : null}
          {data.proposal !== null ? (
            <button
              type="button"
              className="cwl-plan-patch-link"
              onClick={() => {
                setView('dag')
                onFocusInbox?.(data.proposal!.inboxItemId)
              }}
            >
              补丁待审
            </button>
          ) : null}
        </div>
      ) : null}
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
          />
        ) : null}
        {view === 'gantt' ? (
          <PlanGantt
            data={data}
            onFocusInbox={onFocusInbox}
          />
        ) : null}
        {view === 'dag' ? (
          <PlanDag
            data={data}
            onResolveInbox={onResolveInbox}
            focusTaskId={focusTaskId}
            focusNonce={focusNonce}
            onFocusInbox={onFocusInbox}
          />
        ) : null}
      </div>
    </section>
  )
}
