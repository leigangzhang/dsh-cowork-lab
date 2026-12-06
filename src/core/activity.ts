/**
 * 活动流（P6 补充）：右侧 Cowork 面板「活动」标签的条目，从事件日志生成；只追加、只读。
 * 规则以 tests/rules/activity.test.ts（模块 activity）为准。
 *
 * activityEntries(events, ctx) → ActivityEntry[]：ctx.plans / ctx.workItems 是折叠完全部事件后的投影，用来查标题。
 * 逐条事件按下表生成 0 或 1 条，结果按 seq 降序（新的在前）。表外的事件不生成。
 *
 * 记号：
 * - 名(actor)：user 你、master 主会话、planner 规划器、topic 主题、plugin 调度器、watchdog 看门狗。
 * - detail = 名(actor)，有补充时为 `名(actor) · 补充`（补充为空串就不加）。
 * - 截(s) = s 的换行换成空格后取前 40 个码点。
 * - 任务(id) = `<taskId> <task.title>`，任务不在 ctx.plans 里时就是 taskId。
 * - 计划状态名：draft 草稿、approved 已批准、active 进行中、paused 已暂停、done 已完成、cancelled 已取消。
 *
 * | 事件 | category | label | text | 补充 | planId / taskId | target |
 * |---|---|---|---|---|---|---|
 * | plan.created | plan | 计划 | `新计划：截(plan.goal)` | `<tasks 数> 个任务` | plan.planId / null | plan |
 * | plan.status_changed | plan | 计划 | `计划<状态名(from)> → <状态名(to)>` | reason | planId / null | plan |
 * | plan.patched | plan | 计划 · 补丁 | `r<fromRev> → r<toRev>：截(patch.reason)` | '' | planId / null | plan |
 * | plan.patch_proposed | plan | 计划 · 重规划 | `补丁 r<patch.baseRev + 1> 已生成，等你审核` | 收件箱 | proposal.planId / null | inbox（inboxItemId） |
 * | plan.patch_resolved | plan | 计划 · 裁决 | applied `补丁已应用，计划到 r<toRev>`；rejected `补丁已拒绝`；stale `补丁已失效` | '' | 提案的 planId（提案不在 ctx 里则不生成） / null | plan |
 * | plan.policy_changed | rule | 规则 | added 非 null：`新规则 r<policiesRev>：截(added.text)`；否则 `移除规则，r<policiesRev>` | '' | planId / null | plan |
 * | task.status_changed，to = done 且 cause = merged | merge | 合并 | `任务(taskId) 已合并` | '' | task.planId / taskId | null |
 * | task.status_changed，to = done（其他原因） | topic | 主题 | `任务(taskId) 完成` | '' | 同上 | null |
 * | task.status_changed，to = blocked | topic | 主题 | `任务(taskId) 受阻` | note ?? '' | 同上 | null |
 * | assignment.dispatched，route = rotate | topic | 主题 | `任务(assignment.taskId) 轮换到新会话` | '' | 同上 | null |
 * | assignment.dispatched，route = create | topic | 主题 | `任务(assignment.taskId) 新开主题会话` | '' | 同上 | null |
 * | workitem.created | asset | 资料 · 工作项 | item.title | 新工作项 | item.planId / item.taskId | work-item |
 * | suggestion.proposed、suggestion.elements_proposed | asset | 资料 · 建议 | `<工作项标题> 有新建议` | 截(rationale) | 工作项的 planId / taskId | work-item |
 * | workitem.confirmed | asset | 资料 · 确认 | `<工作项标题> 已确认，r<revision>` | '' | 工作项的 planId / taskId | work-item |
 * | studio.asset_added | asset | 资料 · 输入（role input）/ 资料 · 输出（output） | asset.title | sessionId 为 null → 未绑定，否则 已关联会话 | null / asset.taskId | asset |
 *
 * 其余 task.status_changed、assignment.dispatched（route = reuse）、assignment 不在 ctx 里的都不生成。
 * 工作项不在 ctx.workItems 里时，工作项标题用 workItemId，planId / taskId 为 null。
 * 每条：seq、at 取事件；detail 按上面「记号」拼。
 */
import type { ActivityEntry, DomainEvent } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'
import type { Projection } from './plan-projection.ts'
import type { WorkItemProjection } from './work-item.ts'

export function activityEntries(
  _events: readonly DomainEvent[],
  _ctx: { readonly plans: Projection; readonly workItems: WorkItemProjection },
): ActivityEntry[] {
  throw new NotImplementedError('activityEntries（P6 补充）')
}
