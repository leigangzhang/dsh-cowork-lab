/**
 * 收件箱操作（P2）：面板 `POST /inbox/:itemId/resolve` 的后端。用户在收件箱里选了一个操作 →
 * 关闭条目、按操作推进任务或计划、必要时给主题会话投一句话。规则以 tests/rules/inbox-resolve.test.ts 为准。
 *
 * createInboxResolver(deps).resolve({ itemId, actionId, note })：
 * 一、拒绝（按此顺序检查，命中即抛 InboxResolveError，不写事件、不调宿主）：
 *    unknown_item（快照里没有这个条目）→ already_resolved（resolvedAt 不为 null）→
 *    unknown_action（actionId 不在条目的 actions 里）→ note_required（answer 而 note 去首尾空白后为空）→
 *    illegal_state（下表要做的状态转换不在 TASK_TRANSITIONS / PLAN_TRANSITIONS 里，或需要任务、计划而找不到）。
 * 二、事件（projectId，actor = 'user'，at = clock.now()），全部一次 append，写入后逐条推送：
 *    先 inbox.item_resolved { itemId, resolution }，resolution = note 非空时 `<actionId>：<note>`，否则 actionId；
 *    再按 actionId（task = 条目 taskId 对应的任务；live = 该任务在快照里最后一条 state ≠ released 的 assignment，可能没有）：
 *
 * | actionId              | 事件（按顺序）                                                                       | 投给主题会话（append 之后） |
 * |-----------------------|--------------------------------------------------------------------------------------|-----------------------------|
 * | approve               | 计划 draft → approved → active（plan.status_changed，rev = 计划 rev，reason 'inbox_approved'）；计划已是 approved 时只做 approved → active | — |
 * | open、open_session    | 无                                                                                   | — |
 * | answer                | 任务 blocked → running（answered，note）；任务不是 blocked 时不改状态                 | live 有会话：queue `【用户回复】<taskId>：<note>` |
 * | cancel                | live 存在 → assignment.released（cancelled）；任务 → cancelled（cancelled，note）      | live 有会话：steer `【取消】<taskId>：用户在收件箱取消了这个任务，请停止相关工作，不用再上报。` |
 * | requeue               | live 存在 → assignment.released（requeued）；任务 → ready（requeued，note）            | live 有会话：同 cancel 的 steer 文本 |
 * | accept                | 任务 suspect → running（answered）→ reported（reported_done）→ reviewPolicy 为 none：done（accepted）且 live 存在时 assignment.released（done）；否则 in_review（review_requested） | — |
 * | revise                | 任务 suspect → running（needs_revision，note）                                         | live 有会话：queue `【退回修改】<taskId>：<note>`；note 为空时用 `请按复核意见修改后重新上报 done。` |
 * | 其他                  | 无                                                                                   | — |
 *
 *    task.status_changed 的 note：表里写了 note 的用 note（为空时 null），其余 null。
 *    投递抛错吞掉（条目已关闭）。
 * 三、返回 { ok: true }。
 */
import type { InboxItemId, ProjectId } from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'
import type { PlanStore } from './plan-store.ts'

export interface InboxResolverDeps {
  readonly projectId: ProjectId
  readonly ports: Ports
  readonly store: PlanStore
}

export interface InboxResolveInput {
  readonly itemId: InboxItemId
  readonly actionId: string
  readonly note?: string
}

export interface InboxResolver {
  resolve(input: InboxResolveInput): Promise<{ readonly ok: true }>
}

export function createInboxResolver(_deps: InboxResolverDeps): InboxResolver {
  return {
    resolve: async () => {
      throw new NotImplementedError('resolveInboxItem')
    },
  }
}
