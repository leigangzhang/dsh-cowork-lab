/**
 * 计划存储：事件日志之上的命令与快照。规则以 tests/rules/plan-store.test.ts 为准。
 *
 * - 读：`snapshot()` = 读出全部事件，用 projectEvents 从空投影折叠。
 * - 写：命令先校验，通过后一次 `events.append` 追加本命令的全部事件，再把每条已写入的事件
 *   经 `publisher.publish(projectId, { type: 'event', event })` 推给面板。命令被拒时不追加、不推送。
 * - 所有事件 actor = 'plugin'，at = clock.now()，projectId = 创建时给的 projectId。
 *
 * importPlan({ draft, sourceRef })：
 * 1. issues = validatePlanDraft(draft, { pathExists })，再加上与项目已有对象的冲突：featureId、taskId 在整个项目内唯一，
 *    与快照里已有的重复时，每个重复的 Feature 加一条 duplicate_id（taskIds: []），每个重复的任务加一条（taskIds: [该任务]）。
 *    合并后按 PLAN_ISSUE_ORDER 排序，同类按 taskIds 首元素升序（空列表在前）。
 *    有任何 error → 返回 { planId: null, issues }，不写事件、不消耗 id。
 * 2. 否则 planId = options.newPlanId()，追加两条事件：
 *    - plan.created：
 *      plan = { planId, projectId, rev: 1, goal, status: 'draft', autonomy: draft.autonomy ?? 'manual',
 *               budgets: { ...DEFAULT_BUDGETS, ...draft.budgets }, policies: [], policiesRev: 0,
 *               source: { kind: 'import', ref: sourceRef }, runParams: draft.runParams ?? {},
 *               priority: draft.priority ?? 0, createdAt: now, updatedAt: now }
 *      features：按草稿顺序，{ featureId, planId, title, dependsOn, topicId: draft.topicId ?? null, ownedScope, status: 'pending' }
 *      tasks：按草稿顺序，{ taskId, planId, featureId, title, contract: { ...draft.contract, policiesRev: 0 }, dependsOn,
 *               status: 'pending', gate: risk = high ? 'pending' : 'none', attempts: 0, planRev: 1,
 *               readySince: null, workItemId: null }
 *    - plan.validated：{ planId, rev: 1, issues }（issues 只剩 warning，可能为空）
 *    返回 { planId, issues }。
 *
 * setPlanStatus(planId, to, reason)：
 * - 计划不存在 → 抛 PlanCommandError('unknown_plan')；PLAN_TRANSITIONS 不允许 → 抛 PlanCommandError('illegal_status')。
 * - 否则追加 plan.status_changed { planId, rev: 当前 rev, from, to, reason }。
 *
 * applyPatch：补丁的语义（split / merge / reorder …）属于 P5 重规划，P0 不实现，调用抛 NotImplementedError。
 */
import type { PlanDraft, PlanId, PlanIssue, PlanPatch, Plan, ProjectId, RepoPath } from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'
import type { Projection } from './plan-projection.ts'

export interface PlanStoreOptions {
  /** 仓库里是否存在该路径（传给 validatePlanDraft）。 */
  readonly pathExists: (path: RepoPath) => boolean
  /** 新计划 id；宿主适配器用随机 id，测试用确定的序列。 */
  readonly newPlanId: () => PlanId
}

export interface PlanStore {
  snapshot(): Promise<Projection>
  importPlan(input: { readonly draft: PlanDraft; readonly sourceRef: string }): Promise<{ readonly planId: PlanId | null; readonly issues: readonly PlanIssue[] }>
  setPlanStatus(planId: PlanId, to: Plan['status'], reason: string): Promise<void>
  /** P5 实现。 */
  applyPatch(patch: PlanPatch): Promise<{ readonly rev: number | null; readonly issues: readonly PlanIssue[] }>
}

export function createPlanStore(_projectId: ProjectId, _ports: Ports, _options: PlanStoreOptions): PlanStore {
  throw new NotImplementedError('createPlanStore')
}
