/**
 * 计划存储：事件日志之上的投影与命令。
 *
 * - 读：从事件重建当前视图（plan-projection.ts 的 projectEvents，纯函数）。
 * - 写：命令先做确定性校验（plan-validate.ts 的 validatePlanDraft，纯函数），通过后追加事件；不直接改快照。
 *
 * PlanStore 本身（把两者接到 EventLog 上）在两个纯函数通过用例后再实现。
 */
import type { PlanDraft, PlanId, PlanIssue, PlanPatch, Plan, ProjectId } from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'
import type { Projection } from './plan-projection.ts'

export interface PlanStore {
  snapshot(): Promise<Projection>
  importPlan(input: { readonly draft: PlanDraft; readonly sourceRef: string }): Promise<{ readonly planId: PlanId; readonly issues: readonly PlanIssue[] }>
  applyPatch(patch: PlanPatch): Promise<{ readonly rev: number | null; readonly issues: readonly PlanIssue[] }>
  setPlanStatus(planId: PlanId, to: Plan['status'], reason: string): Promise<void>
}

export function createPlanStore(_projectId: ProjectId, _ports: Ports): PlanStore {
  throw new NotImplementedError('createPlanStore')
}
