/**
 * 动态重规划（P5，S6）：给 planner 子代理的增量简报，以及补丁应用后对在跑主题的通知。规则以 tests/rules/replan.test.ts 为准。
 *
 * 流程：主题 replan-request（或用户插话里的新需求）→ master 调 cowork_plan { action: 'replan', planId, reason, taskIds } →
 * 拿到 plannerBrief → 派生 planner 子代理 → 子代理 cowork_plan_submit(kind=patch) → plan-submit 入库（直接应用或成为提案）→
 * 应用后插件按 patchNotices 给被取消任务的主题会话投一句话。被补丁影响但没取消的在跑任务不打断（补丁只能改未开工的任务）。
 *
 * 一、replanBrief(input, request)：input = { plan, features, tasks }（取法同 plan-submit 的 patchInput）；request = { reason, taskIds }。返回多行文本，行之间 `\n`：
 *    1. `【重规划】计划 <planId> rev <rev>：<goal>`
 *    2. `原因：<reason 去首尾空白；为空时「未说明」>`
 *    3. `相关任务：<taskIds 用「、」连接；为空时「无」>`
 *    4. `Feature：` 后接每个 Feature 一行 `- <featureId>｜<title>｜依赖 <dependsOn 用「、」连接或「无」>｜范围 <ownedScope 用「、」连接或「无」>`（input.features 顺序）
 *    5. `任务：` 后接每个未取消的任务一行 `- <taskId>｜<featureId>｜<status>｜依赖 <dependsOn 或「无」>｜<title>`（input.tasks 顺序）
 *    6. 有已取消的任务时：`已取消（id 不能再用）：<id 用「、」连接>`；没有则没有这一行。
 *    7. `可改：pending、ready、replanning 的任务；其他未结束的任务只能 cancel。`
 *    8. `只提交增量：cowork_plan_submit { kind: 'patch', patch: { planId: '<planId>', baseRev: <rev>, reason, ops } }`
 *
 * 二、replanAction(store, params)：cowork_plan action = replan 的处理（门禁已在 handleCoworkPlan 做过）。
 *    - 计划不存在 → { ok: false, planId: null, rev: null, status: null, summary: `计划不存在：<planId>`, issues: [] }。
 *    - 计划 status 是 done 或 cancelled → ok false，planId / rev / status 取计划，summary `计划已结束：<status>`。
 *    - taskIds 里有不属于本计划的 → ok false，planId / rev / status 取计划，summary `任务不在计划里：<这些 id 按参数顺序用「、」连接>`。
 *    - 否则 → ok true，planId / rev / status 取计划，issues []，
 *      plannerBrief = replanBrief({ plan, features: 快照里本计划的 Feature, tasks: 快照里本计划的任务 }（Map 插入顺序）,
 *                                 { reason, taskIds: taskIds ?? [] })，
 *      summary = `已准备重规划：<planId> rev <rev>。派生 planner 子代理并把 plannerBrief 交给它。`
 *
 * 三、patchNotices(patch, toRev, result, assignments)：补丁应用后要投给主题会话的话。
 *    对 result.releases 里的每个 assignment（按顺序），在 assignments 里找到它；sessionId 非 null 时一条：
 *    { taskId, sessionId, mode: 'steer', text: `【取消】<taskId>：计划补丁 rev <toRev> 取消了这个任务（<patchTitle>），请停止相关工作，不用再上报。` }
 *    patchTitle = patch.reason 第一行去首尾空白，为空时「未说明原因」（不截断）。sessionId 为 null 的跳过。
 */
import type {
  Assignment,
  CoworkPlanParams,
  CoworkPlanResult,
  PlanPatch,
  SessionId,
  TaskId,
} from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'
import type { PatchInput, PatchResult } from './plan-patch.ts'
import type { PlanStore } from './plan-store.ts'

export interface ReplanRequest {
  readonly reason: string
  readonly taskIds: readonly TaskId[]
}

export interface PatchNotice {
  readonly taskId: TaskId
  readonly sessionId: SessionId
  readonly mode: 'steer'
  readonly text: string
}

export function replanBrief(_input: Pick<PatchInput, 'plan' | 'features' | 'tasks'>, _request: ReplanRequest): string {
  throw new NotImplementedError('replanBrief（P5）')
}

export async function replanAction(
  _store: PlanStore,
  _params: Extract<CoworkPlanParams, { readonly action: 'replan' }>,
): Promise<CoworkPlanResult> {
  throw new NotImplementedError('replanAction（P5）')
}

export function patchNotices(
  _patch: PlanPatch,
  _toRev: number,
  _result: Pick<PatchResult, 'releases'>,
  _assignments: readonly Assignment[],
): PatchNotice[] {
  throw new NotImplementedError('patchNotices（P5）')
}
