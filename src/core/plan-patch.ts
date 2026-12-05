/**
 * 补丁计算（P5，S6 动态重规划）：把规划器的 PlanPatch 作用在一份计划上，得出补丁后的结果、问题清单和是否需要批准。
 * 纯函数，不写事件；PlanStore.submitPatch / resolveProposal 据此写 plan.patched、plan.patch_proposed 等事件。
 * 规则以 tests/rules/plan-patch.test.ts 为准。
 *
 * planPatch(input, patch, ctx) → PatchOutcome
 *
 * 一、整份拒绝（按此顺序，命中即只返回这一条 error，result = null）：
 *    1. patch.planId ≠ input.plan.planId 或 patch.baseRev ≠ input.plan.rev → stale_rev（taskIds []）。
 *    2. input.plan.status 是 done 或 cancelled → plan_closed（taskIds []）。
 *
 * 二、逐个操作（按 ops 顺序作用在工作副本上；一个操作出错就跳过整个操作，记下 error，继续下一个）：
 *    「可编辑」= 任务当前（工作副本里）状态是 pending、ready 或 replanning。
 *    「新 id」检查：新增的 Feature / 任务 id 与本计划已有的（含已取消）、input.takenIds（项目里其他计划用过的）、
 *    以及本补丁前面已新增的重复 → duplicate_id（任务：taskIds [新 id]；Feature：[]），只跳过重复的那一个，其余照加。
 *
 * | op | 前置条件（不满足 → error，taskIds [目标任务]） | 作用 |
 * |---|---|---|
 * | add | 见「新 id」 | features 追加；tasks 按顺序追加为新任务（见第三节） |
 * | cancel | 每个 taskId 在本计划（unknown_task）；状态不是 done / cancelled（task_locked）。逐个检查，只跳过不满足的那个 | 任务记为取消 |
 * | split | taskId 在本计划（unknown_task）且可编辑（task_locked）；into 的 id 见「新 id」，有任一重复则整个操作跳过 | 原任务取消；into 按顺序作为新任务；其他任务 dependsOn 里的原任务替换为全部 into 的 id |
 * | merge | 每个 taskId 在本计划且可编辑（每个不满足的一条，任一不满足则整个操作跳过）；into 的 id 见「新 id」 | 原任务全部取消；into 作为新任务；其他任务 dependsOn 里的原任务替换为 into 的 id |
 * | reorder | taskId 在本计划且可编辑 | dependsOn 整体替换 |
 * | reassign | taskId 在本计划且可编辑 | featureId 替换（Feature 是否存在由第四节校验） |
 * | updateContract | taskId 在本计划且可编辑 | contract 浅合并（policiesRev 保持）；risk 变为 high 且 gate = none → gate pending；risk 变为 low 且 gate = pending → none；passed 不变 |
 *
 *    dependsOn 替换：只改未取消的任务；替换后去重，保留首次出现的位置；替换出来的 id 与任务自身相同的去掉。
 *
 * 三、新任务（add / split / merge 的 TaskDraft）：{ ...draft, planId, contract: { ...draft.contract, policiesRev: plan.policiesRev },
 *    status: 'pending', gate: risk = high ? 'pending' : 'none', attempts: 0, planRev: toRev, readySince: null, workItemId: null }。
 *    新 Feature：{ ...draft, planId, topicId: draft.topicId ?? null, status: 'pending' }。
 *
 * 四、补丁后校验（所有操作之后）：
 *    1. 用补丁后计划拼一份草稿：features = 原有 + 新增；tasks = 未取消的任务（原有在前，按 input.tasks 顺序；新增在后，按创建顺序）。
 *       草稿任务的 dependsOn 先去掉指向本计划已取消任务的 id（这类依赖由第 2 步报 cancelled_dependency，不报 unknown_dependency）。
 *       跑 validatePlanDraft(草稿, ctx)。error 全部保留；warning 只保留 taskIds 含「新增或内容变化的任务」的。
 *       （duplicate_id 已在第二节查过，validatePlanDraft 不会再报。）
 *    2. cancelled_dependency：未取消且不是 done 的任务，dependsOn 里有本计划已取消的任务（补丁前就取消的也算），每个任务一条，taskIds [该任务]。
 *    3. 全部问题按 PATCH_ISSUE_ORDER 排序，同类按 taskIds 首元素升序（空列表在前），与 plan-validate 相同。
 *    有任一 error → result = null。
 *
 * 五、结果（无 error 时）：
 *    - toRev = plan.rev + 1。
 *    - features：新增的 Feature，按创建顺序（补丁不改已有 Feature）。
 *    - tasks：「新增或内容变化的任务」的补丁后快照，原有在前（input.tasks 顺序）、新增在后（创建顺序）。
 *      内容变化 = dependsOn、featureId、contract 或 gate 任一与补丁前不同（只被取消的不算）。
 *      原有任务的 status 保持补丁前的值，planRev = toRev。
 *    - transitions：按 input.tasks 顺序，然后新增任务（新增任务没有转换），每个任务至多一条，cause 一律 'patch_applied'：
 *        被取消 → { from: 补丁前状态, to: 'cancelled' }；
 *        补丁前为 replanning 且未取消 → to: 'pending'；
 *        补丁前为 ready、未取消，且补丁后它在 taskPredecessors（只算未取消的任务）里有任一前驱不是 done → to: 'pending'。
 *    - releases：被取消任务在 input.assignments 里 state ≠ released 的 assignment，按 input.assignments 顺序，reason 'cancelled'。
 *    - cancelledTaskIds：被取消的任务，按 input.tasks 顺序。
 *    - approvalReasons（按 PATCH_APPROVAL_REASONS 顺序；计划状态为 draft 时一律为空）：
 *        manual：plan.autonomy = manual；
 *        high_risk：autonomy ≠ auto，且有新增任务或 updateContract 的目标任务在补丁后 risk = high；
 *        cancels_active：autonomy ≠ auto，且有被取消的任务补丁前状态不是 pending / ready / replanning；
 *        replan_budget：input.replans ≥ plan.budgets.maxReplans（任何 autonomy）。
 *      needsApproval = approvalReasons 非空。
 */
import type {
  Assignment,
  AssignmentId,
  Feature,
  PatchApprovalReason,
  Plan,
  PlanIssue,
  PlanPatch,
  Task,
  TaskId,
  TaskStatus,
} from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'
import type { ValidationContext } from './plan-validate.ts'

/** 补丁问题的输出顺序。 */
export const PATCH_ISSUE_ORDER: readonly PlanIssue['code'][] = [
  'stale_rev',
  'plan_closed',
  'unknown_task',
  'task_locked',
  'duplicate_id',
  'unknown_feature',
  'unknown_dependency',
  'cancelled_dependency',
  'cycle',
  'glob_in_scope',
  'too_many_tasks',
  'path_missing',
  'scope_overlap',
  'high_risk_gate',
]

export interface PatchInput {
  readonly plan: Plan
  /** 本计划的 Feature，按计划顺序。 */
  readonly features: readonly Feature[]
  /** 本计划的任务（含已取消、已完成），按计划顺序。 */
  readonly tasks: readonly Task[]
  /** 本计划任务的 assignment（含已释放）。 */
  readonly assignments: readonly Assignment[]
  /** 项目里其他计划已用的 featureId / taskId。 */
  readonly takenIds: ReadonlySet<string>
  /** 本计划已应用的补丁数（plan.patched 事件数）。 */
  readonly replans: number
}

export interface PatchTransition {
  readonly taskId: TaskId
  readonly from: TaskStatus
  readonly to: TaskStatus
  readonly cause: 'patch_applied'
}

export interface PatchResult {
  readonly toRev: number
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
  readonly transitions: readonly PatchTransition[]
  readonly releases: readonly { readonly assignmentId: AssignmentId; readonly reason: 'cancelled' }[]
  readonly cancelledTaskIds: readonly TaskId[]
  readonly approvalReasons: readonly PatchApprovalReason[]
  readonly needsApproval: boolean
}

export interface PatchOutcome {
  readonly issues: readonly PlanIssue[]
  /** 有 error 时为 null。 */
  readonly result: PatchResult | null
}

export function planPatch(_input: PatchInput, _patch: PlanPatch, _ctx: ValidationContext): PatchOutcome {
  throw new NotImplementedError('planPatch（P5）')
}
