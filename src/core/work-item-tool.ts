/**
 * cowork_work_item 的处理（P5）：主题对工作项提交建议、回复批注。规则以 tests/rules/work-item-tool.test.ts 为准。
 * 写入全部经 work-item.ts 的 WorkItemCommands（propose、reply），author 一律 'topic'；本模块只做门禁、权限和结果汇总。
 *
 * handleWorkItemTool(caller, params, deps)：
 * 0. 门禁：caller.role 不在 TOOL_ACCESS.cowork_work_item.roles 或 delegationDepth 超过 maxDepth →
 *    { ok: false, results: [], summary: '无权调用 cowork_work_item' }，不读不写。
 * 1. 权限（mayEdit）：主题能操作工作项 W，当且仅当下列之一成立：
 *    a. W.taskId 非 null，计划投影里有这个任务，任务的 Feature 的 topicId 等于 caller.topicId（caller.topicId 非 null）；
 *    b. W 上有批注的 askedSessionId 等于 caller.sessionId（用户在这份文档上点过「让主题修改」并投给了这个会话；
 *       覆盖任务已完成后再批注、以及手动打开、没有任务的文档）。
 * 2. suggest { workItemId, suggestions }（按此顺序检查，命中即返回，不写事件）：
 *    - 工作项不存在 → 每条建议一项 { index, id: null, error: 'unknown_item' }，summary `工作项不存在：<workItemId>`。
 *    - 没有权限 → 每条 not_permitted，summary `无权修改工作项 <workItemId>`。
 *    - suggestions 为空 → results []，summary `没有建议`。
 *    - 超过 WORK_ITEM_SUGGEST_MAX 条 → 每条 too_many，summary `一次最多 ${WORK_ITEM_SUGGEST_MAX} 条建议`。
 *    以上 ok 都是 false。
 *    否则按顺序逐条 commands.propose({ workItemId, anchor, replacement, author: 'topic', threadId, rationale })：
 *    成功 → { index, id: suggestionId, error: null }；抛 WorkItemError → { index, id: null, error: code }（code 不在
 *    WORK_ITEM_TOOL_ERRORS 里的原样抛出）；其他错误原样抛出。每条单独写事件，前面成功的不回滚。
 *    ok = 全部成功。summary：全部成功 `已提交 <n> 条建议，等用户在修订视图里处理。`；
 *    否则 `已提交 <成功数> 条，<失败数> 条被拒：` 后接每条被拒的 `#<index> <error>`，用「、」连接。
 * 3. reply { threadId, body }：
 *    - 批注不存在 → results [{ index: 0, id: null, error: 'unknown_thread' }]，summary `批注不存在：<threadId>`。
 *    - 对批注所在工作项没有权限 → not_permitted，summary `无权回复批注 <threadId>`。
 *    - commands.reply({ threadId, body, author: 'topic' })：成功 → ok true，[{ index: 0, id: commentId, error: null }]，summary `已回复`；
 *      WorkItemError → ok false，error = code，summary `回复被拒：<code>`。
 * 4. 所有 summary 超过 600 字符时截到 599 个字符再加「…」。
 *
 * 读投影：deps.workItems() 给工作项投影，deps.plans() 给计划投影（找任务与 Feature）。
 */
import type { CoworkWorkItemParams, CoworkWorkItemResult, ToolCaller } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'
import type { Projection } from './plan-projection.ts'
import type { WorkItemCommands, WorkItemProjection } from './work-item.ts'

export interface WorkItemToolDeps {
  readonly commands: Pick<WorkItemCommands, 'propose' | 'reply'>
  readonly workItems: () => Promise<WorkItemProjection>
  readonly plans: () => Promise<Projection>
}

export async function handleWorkItemTool(
  _caller: ToolCaller,
  _params: CoworkWorkItemParams,
  _deps: WorkItemToolDeps,
): Promise<CoworkWorkItemResult> {
  throw new NotImplementedError('handleWorkItemTool（P5）')
}
