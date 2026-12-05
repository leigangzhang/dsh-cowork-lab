/**
 * cowork_plan 的处理：master 的计划命令 → PlanStore。规则以 tests/rules/plan-tool.test.ts 为准。
 * 结果只回 id、版本、状态和 ≤ 600 字符的摘要，不回计划全文。
 *
 * 0. 门禁：caller.role 不在 TOOL_ACCESS.cowork_plan.roles，或 delegationDepth 超过 maxDepth →
 *    { ok: false, planId: null, rev: null, status: null, summary: '无权调用 cowork_plan', issues: [] }，不调用 store。
 * 1. import：store.importPlan({ draft, sourceRef })。
 *    - 被拒（planId 为 null）：ok false，planId / rev / status 为 null，issues 原样，
 *      summary = `计划未导入：<error 数> 个错误`，后接每个 error 一行 `\n- <message>`。
 *    - 成功：ok true，rev 1，status 'draft'，issues 原样，
 *      summary = `已导入计划 <planId>「<goal>」：<Feature 数> 个 Feature、<任务数> 个任务，<warning 数> 条提醒。批准后开始调度。`
 * 2. approve { planId, rev }：计划不存在 → ok false，summary `计划不存在：<planId>`；
 *    rev ≠ 当前 rev → ok false，summary `计划版本已变：当前 rev <n>`，rev / status 取当前值；
 *    status ≠ draft → ok false，summary `计划不是草稿：<status>`，rev / status 取当前值；
 *    否则 setPlanStatus(planId, 'approved', 'approved')，再 setPlanStatus(planId, 'active', 'started')；
 *    ok true，status 'active'，summary `已批准并开始调度：「<goal>」`。
 * 3. pause / resume / cancel：目标分别为 paused（reason 取参数）/ active（reason 'resumed'）/ cancelled（reason 取参数）。
 *    计划不存在 → 同上；PLAN_TRANSITIONS 不允许 → ok false，summary `不能从 <当前> 变为 <目标>`，不调用 setPlanStatus；
 *    成功 → ok true，status 为目标，summary 分别为 `已暂停` / `已恢复` / `已取消`。
 * 4. status { planId? }：从 snapshot 取计划（给了 planId 只取这一个；不存在 → ok false，summary `计划不存在：<planId>`），
 *    按 createdAt 升序、planId 升序。每个计划一条 PlanStatusLine：
 *      counts 只含数量 > 0 的任务状态；pendingDecisions = 该计划未解决（resolvedAt 为 null）的收件箱条目数。
 *    summary = 每个计划一行 `<planId> <status> rev<rev>：完成 <done>/<任务总数>，待决 <pendingDecisions>`，用 `\n` 连接；
 *    没有计划时为 `没有计划`。ok true；给了 planId 时 planId / rev / status 取该计划，否则为 null。
 * 5. propose、policy：P1 不支持 → ok false，summary `P1 还不支持 <action>`。
 * 6. 所有 summary 超过 600 字符时截到 599 个字符再加「…」。issues 除 import 外都是 []。
 */
import type { CoworkPlanParams, CoworkPlanResult, ToolCaller } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'
import type { PlanStore } from './plan-store.ts'

export const PLAN_SUMMARY_MAX_CHARS = 600

export async function handleCoworkPlan(_store: PlanStore, _caller: ToolCaller, _params: CoworkPlanParams): Promise<CoworkPlanResult> {
  throw new NotImplementedError('handleCoworkPlan')
}
