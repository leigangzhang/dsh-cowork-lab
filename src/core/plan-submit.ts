/**
 * 补丁入库（P5，S4 / S6）：cowork_plan_submit(kind=patch) 与补丁提案的批准 / 驳回。规则以 tests/rules/plan-submit.test.ts 为准。
 * 补丁的语义（每种操作、校验、是否需要批准）全部在 plan-patch.ts 的 planPatch；本模块只读快照、调用 planPatch、写事件。
 *
 * createPatchCommands(deps)：所有事件 projectId = deps.projectId，at = clock.now()，一个命令一次 events.append，
 * 写入后逐条经 publisher.publish(projectId, { type: 'event', event }) 推送。被拒（返回 rejected 或抛错）时不写事件、不推送。
 *
 * 一、patchInput(snapshot, events, planId)：给 planPatch 的输入。
 *    plan = 快照里的计划；features / tasks = 快照里 planId 相同的（Map 插入顺序）；assignments = taskId 属于这些任务的；
 *    takenIds = 快照里其他计划的全部 featureId 与 taskId；replans = 事件里 type = plan.patched 且 payload.planId 相同的条数。
 *
 * 二、submitPatch(patch, actor)：
 *    1. 计划不存在 → 抛 PlanCommandError('unknown_plan')。
 *    2. outcome = planPatch(patchInput(...), patch, { pathExists })。result 为 null →
 *       返回 { status: 'rejected', rev: null, proposalId: null, issues }。
 *    3. needsApproval = false → 写「应用事件」（第四节），返回 { status: 'applied', rev: toRev, proposalId: null, issues }。
 *    4. needsApproval = true → proposalId = deps.newProposalId()，itemId = deps.newInboxItemId()，依次写：
 *       - plan.patch_proposed { proposal: { proposalId, planId, patch, features, tasks, cancelledTaskIds, approvalReasons,
 *         issues, inboxItemId: itemId, status: 'open', createdAt: now, resolvedAt: null } }（features、tasks 等取 result）
 *       - inbox.item_added { item: { itemId, kind: 'replan', priority: 'normal', title: `重规划：${patchTitle(patch.reason)}`,
 *         body: proposalBody(result), planId, taskId: null, msgId: null,
 *         actions: [{ actionId: 'apply_patch', label: '批准补丁', primary: true }, { actionId: 'reject_patch', label: '驳回', primary: false }],
 *         createdAt: now, resolvedAt: null } }
 *       返回 { status: 'proposed', rev: 计划当前 rev, proposalId, issues }。
 *    事件 actor 取参数 actor（planner 或 master）。
 *
 * 三、resolveProposal(proposalId, decision, note)：decision = 'apply' | 'reject'，actor 'user'。
 *    1. 提案不存在 → 抛 PatchCommandError('unknown_proposal')；status ≠ open → 抛 PatchCommandError('proposal_closed')。
 *    2. 先写 inbox.item_resolved { itemId: proposal.inboxItemId, resolution }（条目已关闭则不写这一条），
 *       resolution = `${decision === 'apply' ? 'apply_patch' : 'reject_patch'}`，note 去首尾空白后非空时再接 `：<note>`。
 *    3. reject → plan.patch_resolved { proposalId, status: 'rejected', toRev: null }；返回 { status: 'rejected', rev: null, issues: [] }。
 *    4. apply → 用当前快照重新跑 planPatch(patchInput(...), proposal.patch, ...)（用户已批准，忽略 needsApproval）：
 *       - result 为 null（计划已变、操作不再合法）→ plan.patch_resolved { status: 'stale', toRev: null }；
 *         返回 { status: 'stale', rev: null, issues: outcome.issues }。
 *       - 否则 → 应用事件（第四节），最后 plan.patch_resolved { status: 'applied', toRev }；返回 { status: 'applied', rev: toRev, issues }。
 *    第 2–4 步的事件在同一次 append 里。
 *
 * 四、应用事件（按顺序）：
 *    plan.patched { planId, fromRev: plan.rev, toRev, patch, features: result.features, tasks: result.tasks }；
 *    每条 result.releases → assignment.released { assignmentId, reason: 'cancelled' }；
 *    每条 result.transitions → task.status_changed { taskId, from, to, cause: 'patch_applied', note: patch.reason }。
 *
 * 五、文案：
 *    patchTitle(reason) = reason 第一行去首尾空白，超过 40 个字符截到 39 个再加「…」；为空时为「未说明原因」。
 *    proposalBody(result) = 下列非空的行用 `\n` 连接：
 *      `新增 <n> 个任务：<id>、<id>…`（新增任务 = result.tasks 里不在原计划的）、
 *      `修改 <n> 个任务：…`（result.tasks 里原有的）、`取消 <n> 个任务：…`（cancelledTaskIds）、
 *      `需要批准：<原因>`（approvalReasons 按 manual → 计划设为手动批准、high_risk → 含高风险任务、
 *       cancels_active → 会取消已开工的任务、replan_budget → 重规划次数已到预算，用「、」连接）。
 *      id 列表用「、」连接，按 result 中的顺序。
 *
 * 六、handlePlanSubmit(caller, params, commands)：cowork_plan_submit 的处理。
 *    - 门禁同 plan-tool：caller.role 不在 TOOL_ACCESS.cowork_plan_submit.roles 或 delegationDepth 超过 maxDepth →
 *      { ok: false, planId: params 里的 planId, rev: null, issues: [], summary: '无权调用 cowork_plan_submit' }。
 *    - kind = 'plan'：P5 第一批不支持 → ok false，summary `P5 还不支持提交整份计划，请用 cowork_plan import`。
 *    - kind = 'patch'：commands.submitPatch(patch, 'planner')；计划不存在（PlanCommandError unknown_plan）→
 *      ok false，summary `计划不存在：<planId>`。
 *      rejected → ok false，summary `补丁未通过：<error 数> 个错误`，后接每个 error 一行 `\n- <message>`；
 *      applied → ok true，summary `补丁已应用：rev <rev>`；
 *      proposed → ok true，summary `补丁待批准（<proposalId>），已进收件箱`。
 *      rev 取返回值，issues 原样。summary 超过 600 字符按 plan-tool 的规则截断。
 */
import type {
  CoworkPlanSubmitParams,
  CoworkPlanSubmitResult,
  DomainEvent,
  EventActor,
  InboxItemId,
  PlanId,
  PlanIssue,
  PlanPatch,
  ProjectId,
  RepoPath,
  ToolCaller,
} from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'
import type { PatchInput } from './plan-patch.ts'
import type { Projection } from './plan-projection.ts'

export type PatchCommandErrorCode = 'unknown_proposal' | 'proposal_closed'

/** 提案命令被拒：不写事件。 */
export class PatchCommandError extends Error {
  readonly code: PatchCommandErrorCode
  constructor(code: PatchCommandErrorCode, detail: string) {
    super(detail)
    this.name = 'PatchCommandError'
    this.code = code
  }
}

export interface PatchCommandDeps {
  readonly projectId: ProjectId
  readonly ports: Ports
  readonly pathExists: (path: RepoPath) => boolean
  readonly newProposalId: () => string
  readonly newInboxItemId: () => InboxItemId
}

export interface SubmitPatchResult {
  readonly status: 'rejected' | 'applied' | 'proposed'
  readonly rev: number | null
  readonly proposalId: string | null
  readonly issues: readonly PlanIssue[]
}

export interface ResolveProposalResult {
  readonly status: 'applied' | 'rejected' | 'stale'
  readonly rev: number | null
  readonly issues: readonly PlanIssue[]
}

export interface PatchCommands {
  submitPatch(patch: PlanPatch, actor: Extract<EventActor, 'planner' | 'master'>): Promise<SubmitPatchResult>
  resolveProposal(proposalId: string, decision: 'apply' | 'reject', note: string): Promise<ResolveProposalResult>
}

export function patchInput(_snapshot: Projection, _events: readonly DomainEvent[], _planId: PlanId): PatchInput {
  throw new NotImplementedError('patchInput（P5）')
}

export function createPatchCommands(_deps: PatchCommandDeps): PatchCommands {
  throw new NotImplementedError('createPatchCommands（P5）')
}

export async function handlePlanSubmit(
  _caller: ToolCaller,
  _params: CoworkPlanSubmitParams,
  _commands: PatchCommands,
): Promise<CoworkPlanSubmitResult> {
  throw new NotImplementedError('handlePlanSubmit（P5）')
}
