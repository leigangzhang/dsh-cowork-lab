/**
 * 列表视图（T-0027）：计划页的默认视图，按 Feature 分组。
 *
 * 每组标题 + 组内完成数；每个任务一行：任务号、标题、状态 Chip、会话、开工、完成、活跃耗时、token。
 * 状态标签与色调、时间与 token 格式化统一取 plan-view-data.ts，不在这里另写一份。
 * 窄屏（面板宽度小）由 CSS 容器查询只保留任务号、标题、状态与活跃耗时。
 */
import type { ReactElement } from 'react'
import { DEFAULT_RUN_PARAMS, type FeatureId, type Task } from '../../../src/protocol/index.ts'
import { effectiveRunParams } from '../../../src/core/index.ts'
import { openWorkItem } from '../host/host-sim.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import {
  formatClock,
  formatMinutes,
  formatTokens,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
  type PlanViewData,
} from './plan-view-data.ts'

interface TaskGroup {
  readonly featureId: FeatureId
  readonly title: string
  readonly tasks: readonly Task[]
}

/** 按 Feature 顺序分组；任务的 Feature 不在 features 里时按 featureId 补一组，不丢任务。 */
function groupTasks(data: PlanViewData): readonly TaskGroup[] {
  const tasksByFeature = new Map<FeatureId, Task[]>()
  for (const task of data.tasks) {
    const tasks = tasksByFeature.get(task.featureId) ?? []
    tasks.push(task)
    tasksByFeature.set(task.featureId, tasks)
  }

  const groups: TaskGroup[] = []
  for (const feature of data.features) {
    const tasks = tasksByFeature.get(feature.featureId)
    if (tasks === undefined) continue
    tasksByFeature.delete(feature.featureId)
    groups.push({ featureId: feature.featureId, title: feature.title, tasks })
  }
  for (const [featureId, tasks] of tasksByFeature) {
    groups.push({ featureId, title: featureId, tasks })
  }
  return groups
}

export interface PlanListProps {
  readonly data: PlanViewData
}

export function PlanList({ data }: PlanListProps): ReactElement {
  const utcOffset = effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params.utcOffsetMinutes
  const observations = new Map(data.observation.tasks.map((observation) => [observation.taskId, observation]))
  const groups = groupTasks(data)

  if (groups.length === 0) {
    return (
      <p className="cwl-plan-empty" data-testid="plan-list-empty">
        这个计划还没有任务。
      </p>
    )
  }

  return (
    <div className="cwl-plan-list" data-testid="plan-list">
      <div className="cwl-plan-row cwl-plan-list-head" aria-hidden="true">
        <span className="cwl-plan-num">任务</span>
        <span className="cwl-plan-name">标题</span>
        <span className="cwl-plan-status">状态</span>
        <span className="cwl-plan-col cwl-plan-col-session">会话</span>
        <span className="cwl-plan-col cwl-plan-col-start">开工</span>
        <span className="cwl-plan-col cwl-plan-col-finish">完成</span>
        <span className="cwl-plan-col cwl-plan-col-active">活跃</span>
        <span className="cwl-plan-col cwl-plan-col-token">token</span>
      </div>
      {groups.map((group) => {
        const done = group.tasks.filter((task) => observations.get(task.taskId)?.status === 'done').length
        return (
          <section className="cwl-plan-group" data-testid={`plan-list-group-${group.featureId}`} key={group.featureId}>
            <h3 className="cwl-plan-group-h">
              <span className="cwl-plan-group-title">{group.title}</span>
              <span className="cwl-plan-group-count">完成 {done} / {group.tasks.length}</span>
            </h3>
            <ul className="cwl-plan-rows">
              {group.tasks.map((task) => {
                const observation = observations.get(task.taskId)
                if (observation === undefined) return null
                const workItemId = task.workItemId
                return (
                  <li className="cwl-plan-row" data-testid={`plan-list-task-${task.taskId}`} key={task.taskId}>
                    <span className="cwl-plan-num">{task.taskId}</span>
                    <span className="cwl-plan-name" title={observation.title}>{observation.title}</span>
                    <span className="cwl-plan-status">
                      <Chip className="cwl-chip" tone={TASK_STATUS_TONE[observation.status]}>
                        {TASK_STATUS_LABEL[observation.status]}
                      </Chip>
                    </span>
                    <span className="cwl-plan-col cwl-plan-col-session" title={observation.sessionId ?? undefined}>
                      {observation.sessionId ?? '—'}
                    </span>
                    <span className="cwl-plan-col cwl-plan-col-start">
                      {formatClock(observation.dispatchedAt, utcOffset)}
                    </span>
                    <span className="cwl-plan-col cwl-plan-col-finish">
                      {formatClock(observation.finishedAt, utcOffset)}
                    </span>
                    <span className="cwl-plan-col cwl-plan-col-active">{formatMinutes(observation.activeMinutes)}</span>
                    <span className="cwl-plan-col cwl-plan-col-token">{formatTokens(observation.tokens)}</span>
                    {workItemId === null ? null : (
                      <span className="cwl-plan-doc-action">
                        <Button
                          variant="ghost"
                          className="cwl-btn cwl-plan-open"
                          testId={`plan-open-work-item-${task.taskId}`}
                          onClick={() => openWorkItem(workItemId, task.title)}
                        >
                          打开文档
                        </Button>
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
