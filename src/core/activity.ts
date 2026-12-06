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
 * | interjection.classified（P7） | decision → topic、policy → rule、request → plan | 插话 · 决定 / 插话 · 规则 / 插话 · 新需求 | 截(text) | forwarded `已转发给 <taskId>`；policy_added `已记为规则`；replan_requested `已交规划器` | planId / taskId | plan |
 * | interjection.revoked（P7） | 同被撤回那条 | 插话 · 撤回 | `已撤回：截(text)` | '' | 同被撤回那条 | plan |
 * | plan.proposed（P7） | plan | 计划 · 规划 | `规划中：截(goal)` | `批准：<always 总要批准 / auto 按风险与预算自动>` | planId / null | null |
 * | plan.created | plan | 计划 | `新计划：截(plan.goal)` | `<tasks 数> 个任务` | plan.planId / null | plan |
 * | plan.status_changed | plan | 计划 | `计划<状态名(from)> → <状态名(to)>` | reason | planId / null | plan |
 * | plan.patched | plan | 计划 · 补丁 | `r<fromRev> → r<toRev>：截(patch.reason)` | '' | planId / null | plan |
 * | plan.patch_proposed | plan | 计划 · 重规划 | `补丁 r<patch.baseRev + 1> 已生成，等你审核` | 收件箱 | proposal.planId / null | inbox（inboxItemId） |
 * | plan.patch_resolved | plan | 计划 · 裁决 | applied `补丁已应用，计划到 r<toRev>`；rejected `补丁已拒绝`；stale `补丁已失效` | '' | 提案的 planId（提案不在 ctx 里则不生成） / null | plan |
 * | plan.policy_changed | rule | 规则 | added 非 null：`新规则 r<policiesRev>：截(added.text)`；否则 `移除规则，r<policiesRev>` | '' | planId / null | plan |
 * | task.status_changed，to = done 且 cause = merged | merge | 合并 | note 形如 `合并 <commit>`（merge-flow 写的）时 `任务(taskId) 合入 main · <commit>`（P7）；否则 `任务(taskId) 已合并` | '' | task.planId / taskId | null |
 * | task.status_changed，to = done（其他原因） | topic | 主题 | `任务(taskId) 完成` | '' | 同上 | null |
 * | task.status_changed，to = blocked | topic | 主题 | `任务(taskId) 受阻` | note ?? '' | 同上 | null |
 * | assignment.dispatched，route = rotate | topic | 主题 | `任务(assignment.taskId) 轮换到新会话` | '' | 同上 | null |
 * | assignment.dispatched，route = create | topic | 主题 | `任务(assignment.taskId) 新开主题会话` | '' | 同上 | null |
 * | workitem.created | asset | 资料 · 工作项 | item.title | 新工作项 | item.planId / item.taskId | work-item |
 * | suggestion.proposed、suggestion.elements_proposed | asset | 资料 · 建议 | `<工作项标题> 有新建议` | 截(rationale) | 工作项的 planId / taskId | work-item |
 * | workitem.confirmed | asset | 资料 · 确认 | `<工作项标题> 已确认，r<revision>` | '' | 工作项的 planId / taskId | work-item |
 * | decision.proposed（P7，1.4.0） | rule | 决策 · 提案 | 截(decision.title) | 类别名（见下） | decision.planId / decision.taskId | work-item（decision.workItemId） |
 * | decision.resolved（P7） | rule | 决策 · 落地（implemented）/ 决策 · 驳回（rejected） | 截(记录标题) | 类别名 | 记录的 planId / taskId | work-item |
 * | project.run_params_changed（P7，1.5.0） | rule | 运行参数 · 项目默认 | `项目默认运行参数已更新，覆盖 <runParams 里非 undefined 的键数> 项` | '' | null / null | null |
 * | watchdog.signal，kind = session_pattern（P7，1.5.0） | topic | 看门狗 · <rule> | 截(evidence 第一行) | action = hint → `已提醒会话`；alert → `进收件箱`；dry-run 时 `只记录` | null / taskId | inbox（inboxItemId 非 null 时），否则 null |
 * | studio.asset_added | asset | 资料 · 输入（role input）/ 资料 · 输出（output） | asset.title | sessionId 为 null → 未绑定，否则 已关联会话 | null / asset.taskId | asset |
 *
 * 其余 task.status_changed、assignment.dispatched（route = reuse）、assignment 不在 ctx 里的都不生成。
 * 工作项不在 ctx.workItems 里时，工作项标题用 workItemId，planId / taskId 为 null。
 * 每条：seq、at 取事件；detail 按上面「记号」拼。
 * P7：interjection.classified 生成的条目在 revocableIds(events, ctx.plans.tasks)（interjection.ts）里时带 revoke { interjectionId }，
 * 其他条目不带 revoke 字段。interjection.revoked 找不到对应 classified 时不生成。
 * P7（1.4.0）：决策记录正文的 workitem.created（workItemId 是某条 decision.proposed 的 workItemId）不生成，由 decision.proposed 那条代表；
 * decision.resolved 找不到记录时不生成。类别名：feature 功能、bug-fix 缺陷修复、simplification 简化、architecture 架构、
 * process 流程、testing 测试。
 */
import type {
  ActivityCategory,
  ActivityEntry,
  DomainEvent,
  EventActor,
  Interjection,
  InterjectionKind,
  PlanStatus,
} from '../protocol/index.ts'
import { DECISION_CLASS_NAMES, projectDecisions } from './decision.ts'
import { revocableIds } from './interjection.ts'
import type { Projection } from './plan-projection.ts'
import type { WorkItemProjection } from './work-item.ts'

const ACTOR_NAMES: Record<EventActor, string> = {
  user: '你',
  master: '主会话',
  planner: '规划器',
  topic: '主题',
  plugin: '调度器',
  watchdog: '看门狗',
}

const PLAN_STATUS_NAMES: Record<PlanStatus, string> = {
  draft: '草稿',
  approved: '已批准',
  active: '进行中',
  paused: '已暂停',
  done: '已完成',
  cancelled: '已取消',
}

const INTERJECTION_CATEGORY: Record<InterjectionKind, ActivityCategory> = { decision: 'topic', policy: 'rule', request: 'plan' }
const INTERJECTION_LABEL: Record<InterjectionKind, string> = { decision: '决定', policy: '规则', request: '新需求' }

const TITLE_CHARS = 40

function truncate(text: string): string {
  return Array.from(text.replace(/\r\n|\r|\n/g, ' ')).slice(0, TITLE_CHARS).join('')
}

function detail(actor: EventActor, supplement: string): string {
  const name = ACTOR_NAMES[actor]
  return supplement === '' ? name : `${name} · ${supplement}`
}

function taskLabel(plans: Projection, taskId: string): string {
  const task = plans.tasks.get(taskId)
  return task === undefined ? taskId : `${task.taskId} ${task.title}`
}

export function activityEntries(
  events: readonly DomainEvent[],
  ctx: { readonly plans: Projection; readonly workItems: WorkItemProjection },
): ActivityEntry[] {
  const entries: ActivityEntry[] = []
  const revocable = revocableIds(events, ctx.plans.tasks)
  const interjections = new Map<string, Interjection>()
  const decisions = projectDecisions(events)
  const decisionWorkItems = new Set([...decisions.values()].map((record) => record.workItemId))
  for (const event of events) {
    if (event.type === 'interjection.classified') {
      interjections.set(event.payload.interjection.interjectionId, event.payload.interjection)
    }
  }

  for (const event of events) {
    const base = { seq: event.seq, at: event.at }

    switch (event.type) {
      case 'interjection.classified': {
        const { interjection } = event.payload
        const effect = interjection.effect
        const supplement = effect.kind === 'forwarded'
          ? `已转发给 ${effect.taskId}`
          : effect.kind === 'policy_added' ? '已记为规则' : '已交规划器'
        const entry: ActivityEntry = {
          ...base,
          category: INTERJECTION_CATEGORY[interjection.kind],
          label: `插话 · ${INTERJECTION_LABEL[interjection.kind]}`,
          text: truncate(interjection.text),
          detail: detail(event.actor, supplement),
          planId: interjection.planId,
          taskId: interjection.taskId,
          target: { kind: 'plan', planId: interjection.planId },
        }
        entries.push(revocable.has(interjection.interjectionId)
          ? { ...entry, revoke: { interjectionId: interjection.interjectionId } }
          : entry)
        break
      }
      case 'interjection.revoked': {
        const interjection = interjections.get(event.payload.interjectionId)
        if (interjection === undefined) break
        entries.push({
          ...base,
          category: INTERJECTION_CATEGORY[interjection.kind],
          label: '插话 · 撤回',
          text: `已撤回：${truncate(interjection.text)}`,
          detail: detail(event.actor, ''),
          planId: interjection.planId,
          taskId: interjection.taskId,
          target: { kind: 'plan', planId: interjection.planId },
        })
        break
      }
      case 'plan.proposed': {
        entries.push({
          ...base,
          category: 'plan',
          label: '计划 · 规划',
          text: `规划中：${truncate(event.payload.goal)}`,
          detail: detail(event.actor, `批准：${event.payload.approval === 'always' ? '总要批准' : '按风险与预算自动'}`),
          planId: event.payload.planId,
          taskId: null,
          target: null,
        })
        break
      }
      case 'plan.created': {
        entries.push({
          ...base,
          category: 'plan',
          label: '计划',
          text: `新计划：${truncate(event.payload.plan.goal)}`,
          detail: detail(event.actor, `${event.payload.tasks.length} 个任务`),
          planId: event.payload.plan.planId,
          taskId: null,
          target: { kind: 'plan', planId: event.payload.plan.planId },
        })
        break
      }
      case 'plan.status_changed': {
        entries.push({
          ...base,
          category: 'plan',
          label: '计划',
          text: `计划${PLAN_STATUS_NAMES[event.payload.from]} → ${PLAN_STATUS_NAMES[event.payload.to]}`,
          detail: detail(event.actor, event.payload.reason),
          planId: event.payload.planId,
          taskId: null,
          target: { kind: 'plan', planId: event.payload.planId },
        })
        break
      }
      case 'plan.patched': {
        entries.push({
          ...base,
          category: 'plan',
          label: '计划 · 补丁',
          text: `r${event.payload.fromRev} → r${event.payload.toRev}：${truncate(event.payload.patch.reason)}`,
          detail: detail(event.actor, ''),
          planId: event.payload.planId,
          taskId: null,
          target: { kind: 'plan', planId: event.payload.planId },
        })
        break
      }
      case 'plan.patch_proposed': {
        const { proposal } = event.payload
        entries.push({
          ...base,
          category: 'plan',
          label: '计划 · 重规划',
          text: `补丁 r${proposal.patch.baseRev + 1} 已生成，等你审核`,
          detail: detail(event.actor, '收件箱'),
          planId: proposal.planId,
          taskId: null,
          target: { kind: 'inbox', itemId: proposal.inboxItemId },
        })
        break
      }
      case 'plan.patch_resolved': {
        const proposal = ctx.plans.proposals.get(event.payload.proposalId)
        if (proposal === undefined) break
        const text = event.payload.status === 'applied'
          ? `补丁已应用，计划到 r${event.payload.toRev}`
          : event.payload.status === 'rejected' ? '补丁已拒绝' : '补丁已失效'
        entries.push({
          ...base,
          category: 'plan',
          label: '计划 · 裁决',
          text,
          detail: detail(event.actor, ''),
          planId: proposal.planId,
          taskId: null,
          target: { kind: 'plan', planId: proposal.planId },
        })
        break
      }
      case 'plan.policy_changed': {
        const { added, policiesRev, planId } = event.payload
        entries.push({
          ...base,
          category: 'rule',
          label: '规则',
          text: added === null
            ? `移除规则，r${policiesRev}`
            : `新规则 r${policiesRev}：${truncate(added.text)}`,
          detail: detail(event.actor, ''),
          planId,
          taskId: null,
          target: { kind: 'plan', planId },
        })
        break
      }
      case 'task.status_changed': {
        const { taskId, to, cause, note } = event.payload
        if (to === 'done') {
          const merged = cause === 'merged'
          const commit = merged && note !== null ? /^合并 (\S+)$/.exec(note)?.[1] : undefined
          entries.push({
            ...base,
            category: merged ? 'merge' : 'topic',
            label: merged ? '合并' : '主题',
            text: `${taskLabel(ctx.plans, taskId)} ${merged ? (commit === undefined ? '已合并' : `合入 main · ${commit}`) : '完成'}`,
            detail: detail(event.actor, ''),
            planId: ctx.plans.tasks.get(taskId)?.planId ?? null,
            taskId,
            target: null,
          })
        } else if (to === 'blocked') {
          entries.push({
            ...base,
            category: 'topic',
            label: '主题',
            text: `${taskLabel(ctx.plans, taskId)} 受阻`,
            detail: detail(event.actor, note ?? ''),
            planId: ctx.plans.tasks.get(taskId)?.planId ?? null,
            taskId,
            target: null,
          })
        }
        break
      }
      case 'assignment.dispatched': {
        const assignment = ctx.plans.assignments.get(event.payload.assignmentId)
        if (assignment === undefined || event.payload.route === 'reuse') break
        const label = taskLabel(ctx.plans, assignment.taskId)
        entries.push({
          ...base,
          category: 'topic',
          label: '主题',
          text: event.payload.route === 'rotate' ? `${label} 轮换到新会话` : `${label} 新开主题会话`,
          detail: detail(event.actor, ''),
          planId: ctx.plans.tasks.get(assignment.taskId)?.planId ?? null,
          taskId: assignment.taskId,
          target: null,
        })
        break
      }
      case 'project.run_params_changed': {
        const count = Object.values(event.payload.runParams).filter((value) => value !== undefined).length
        entries.push({
          ...base,
          category: 'rule',
          label: '运行参数 · 项目默认',
          text: `项目默认运行参数已更新，覆盖 ${count} 项`,
          detail: detail(event.actor, ''),
          planId: null,
          taskId: null,
          target: null,
        })
        break
      }
      case 'watchdog.signal': {
        const { kind, rule, evidence, action, dryRun, inboxItemId, taskId } = event.payload
        if (kind !== 'session_pattern' || rule === undefined) break
        entries.push({
          ...base,
          category: 'topic',
          label: `看门狗 · ${rule}`,
          text: truncate(evidence.split('\n')[0]?.trim() ?? ''),
          detail: detail(event.actor, dryRun ? '只记录' : action === 'hint' ? '已提醒会话' : '进收件箱'),
          planId: null,
          taskId,
          target: inboxItemId === null ? null : { kind: 'inbox', itemId: inboxItemId },
        })
        break
      }
      case 'decision.proposed':
      case 'decision.resolved': {
        const record = decisions.get(event.type === 'decision.proposed' ? event.payload.decision.decisionId : event.payload.decisionId)
        if (record === undefined) break
        const label = event.type === 'decision.proposed'
          ? '决策 · 提案'
          : event.payload.status === 'implemented' ? '决策 · 落地' : '决策 · 驳回'
        entries.push({
          ...base,
          category: 'rule',
          label,
          text: truncate(record.title),
          detail: detail(event.actor, DECISION_CLASS_NAMES[record.class]),
          planId: record.planId,
          taskId: record.taskId,
          target: { kind: 'work-item', workItemId: record.workItemId },
        })
        break
      }
      case 'workitem.created': {
        const { item } = event.payload
        if (decisionWorkItems.has(item.workItemId)) break
        entries.push({
          ...base,
          category: 'asset',
          label: '资料 · 工作项',
          text: item.title,
          detail: detail(event.actor, '新工作项'),
          planId: item.planId,
          taskId: item.taskId,
          target: { kind: 'work-item', workItemId: item.workItemId },
        })
        break
      }
      case 'suggestion.proposed':
      case 'suggestion.elements_proposed': {
        const { workItemId, rationale } = event.payload.suggestion
        const item = ctx.workItems.items.get(workItemId)
        entries.push({
          ...base,
          category: 'asset',
          label: '资料 · 建议',
          text: `${item?.title ?? workItemId} 有新建议`,
          detail: detail(event.actor, truncate(rationale)),
          planId: item?.planId ?? null,
          taskId: item?.taskId ?? null,
          target: { kind: 'work-item', workItemId },
        })
        break
      }
      case 'workitem.confirmed': {
        const { workItemId, revision } = event.payload
        const item = ctx.workItems.items.get(workItemId)
        entries.push({
          ...base,
          category: 'asset',
          label: '资料 · 确认',
          text: `${item?.title ?? workItemId} 已确认，r${revision}`,
          detail: detail(event.actor, ''),
          planId: item?.planId ?? null,
          taskId: item?.taskId ?? null,
          target: { kind: 'work-item', workItemId },
        })
        break
      }
      case 'studio.asset_added': {
        const { asset } = event.payload
        entries.push({
          ...base,
          category: 'asset',
          label: asset.role === 'input' ? '资料 · 输入' : '资料 · 输出',
          text: asset.title,
          detail: detail(event.actor, asset.sessionId === null ? '未绑定' : '已关联会话'),
          planId: null,
          taskId: asset.taskId,
          target: { kind: 'asset', assetId: asset.assetId },
        })
        break
      }
      default:
        break
    }
  }

  return entries.sort((left, right) => right.seq - left.seq)
}
