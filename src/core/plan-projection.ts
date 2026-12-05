/**
 * 事件 → 投影。纯函数，不修改 base（返回新的 Map）；规则以 tests/rules/plan-projection.test.ts 为准。
 *
 * 严格模式：日志与投影对不上就抛 {@link ProjectionError}（带出错事件的 seq），不跳过、不猜。
 * - 事件 seq 必须严格大于当前 seq（base.seq 及前一条事件）。
 * - 引用的 plan / feature / task / assignment / inbox 条目必须已存在；插入的 id 不能已存在。
 *
 * 每种事件的折叠（未列出的事件只推进 seq）：
 *
 * | 事件 | 投影变化 |
 * |---|---|
 * | plan.created | 插入 plan、features、tasks（任一 id 已存在则抛错） |
 * | plan.validated | 无 |
 * | plan.status_changed | plan.status = to，rev = payload.rev，updatedAt = at；当前 status ≠ from 则抛错 |
 * | plan.patched | 当前 rev ≠ fromRev 则抛错；plan.rev = toRev，updatedAt = at；features、tasks 按 id 覆盖或插入 |
 * | plan.policy_changed | rev、policiesRev 取载荷；added 追加到 policies；removedPolicyId 从 policies 删除（不存在则抛错）；updatedAt = at |
 * | feature.topic_bound | feature.topicId = topicId |
 * | task.status_changed | 当前 status ≠ from、或 canTransition(from, to) 为 false 则抛错；status = to；进入 ready 时 readySince = at，进入 pending 时 readySince = null，其他保持；进入 dispatched 时 attempts + 1 |
 * | assignment.reserved | 插入 assignment |
 * | assignment.dispatched | state = dispatched，topicId、sessionId 取载荷，dispatchedAt = at；当前 state ≠ reserved 则抛错 |
 * | assignment.progress | lastProgressAt = 载荷 at；state 为 dispatched 时改为 running 并 startedAt = 载荷 at；tokensAtStart 为 null 且载荷 sessionTokens 非 null 时记下；已 released 则抛错 |
 * | assignment.released | state = released；已 released 则抛错（tokensAtEnd 由后续协议补，P0 不动） |
 * | inbox.item_added | 插入 item |
 * | inbox.item_resolved | resolvedAt = at；已 resolved 则抛错 |
 * | message.* / timer.* / watchdog.signal | 无（这些不在 Projection 里） |
 */
import type { Assignment, DomainEvent, Feature, InboxItem, Plan, PlanId, Task } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

export interface Projection {
  readonly seq: number
  readonly plans: ReadonlyMap<PlanId, Plan>
  readonly features: ReadonlyMap<string, Feature>
  readonly tasks: ReadonlyMap<string, Task>
  readonly assignments: ReadonlyMap<string, Assignment>
  readonly inbox: ReadonlyMap<string, InboxItem>
}

export const EMPTY_PROJECTION: Projection = Object.freeze({
  seq: 0,
  plans: new Map(),
  features: new Map(),
  tasks: new Map(),
  assignments: new Map(),
  inbox: new Map(),
})

export function projectEvents(_base: Projection, _events: readonly DomainEvent[]): Projection {
  throw new NotImplementedError('projectEvents')
}
