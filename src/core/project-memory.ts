/**
 * 项目记忆（P8，协议 1.7.0，模块 project-memory）：GET /memory 的 ProjectMemoryView，以及「新增规则」「新增约定」的命令。
 * 规则以 tests/rules/project-memory.test.ts 为准。决策记录（decision.ts）与运行参数变更（run-params.ts runParamChanges）
 * 沿用已有数据，不在这里。
 *
 * 一、projectMemoryView({ now, projection, events })：
 *  1. rules：projection.plans 里 status ≠ cancelled 的计划按 Map 顺序，每个计划的 policies 按数组顺序，一条一项：
 *     - planId = 计划；add = 本计划 plan.policy_changed 里 added.policyId 等于它的最后一条事件（没有为 undefined）。
 *     - rev = add 的 payload.policiesRev；没有 add（随 plan.created 来的）为 0。
 *     - source：有 interjection.classified 的 effect 是 { kind: 'policy_added', policyId: 它 } →
 *       { kind: 'user', sessionId: interjection.sessionId ?? null, quote: interjection.text, interjectionId }；
 *       否则 add.actor = 'user' → panel；add.actor 是其他值 → master；没有 add → plan。这三种 sessionId、quote、interjectionId 为 null。
 *     - inFlight：本计划任务的 assignment 里 state ≠ released、dispatchedAt 与 sessionId 都非 null 的条数。
 *     - delivered：其中 deliveredRev ≥ rev 的条数。deliveredRev = max(任务 contract.policiesRev, 本 assignment 的补发版本)；
 *       补发版本 = watchdog.signal 里 action = resend_policies、dryRun = false、assignmentId = 本条的 key 末尾「@」之后的整数
 *       （key 格式见 watchdog.ts 第 6 步），取最大，没有为 0。
 *     - violations：watchdog.signal 里 dryRun = false 且 payload.policyId 等于它的条数。
 *     排序：policy.createdAt 升序，再 policyId 升序。
 *  2. conventions：project.convention_changed 按 seq 折叠（added 追加，removedConventionId 删掉），按 createdAt 升序，再 conventionId。
 *  3. ownership：status ≠ cancelled 的计划的 Feature（projection.features 顺序，planId 属于这些计划且 Feature status ≠ cancelled），
 *     每个 ownedScope 路径一行 { path, featureId, planId, topicId }，按 Feature 顺序、路径在 ownedScope 里的顺序。
 *  4. planSummaries：status 为 done 或 cancelled 的计划：
 *     - finishedAt = 本计划最后一条 to 等于当前 status 的 plan.status_changed 的 at；没有就用 plan.updatedAt。
 *     - activeMinutes、tokensUsed = observePlan({ now: finishedAt, plan, 本计划 features / tasks / assignments,
 *       suspensions: projection.suspensions }) 的 activeMinutes、tokensUsed。
 *     - replans = 本计划 plan.patched 的条数；tasksDone / tasksCancelled = 本计划任务 done / cancelled 的个数。
 *     - openInboxItemIds = projection.inbox 里 resolvedAt 为 null、planId 等于本计划或 taskId 属于本计划任务的，按 createdAt 升序。
 *     排序：finishedAt 降序，再 planId 升序。
 *
 * 二、createMemoryCommands({ projectId, ports, store, newPolicyId, newConventionId })：事件 actor 'user'，at = clock.now()，
 *  projectId = deps.projectId，一次 append，写入后逐条推送。
 *  - addPolicy({ planId?, text, enforcedBy? }) = POST /memory/policies：
 *    text 去首尾空白为空 → { ok: false, policyId: null, rev: null }；
 *    planId 给了：计划不存在或已 done / cancelled → 同上拒绝；没给：取 status 不是 done / cancelled 的计划里 updatedAt 最晚的
 *    （同时刻 planId 大的），没有 → 同上拒绝。
 *    policy = { policyId: newPolicyId(), text（去空白）, enforcedBy: enforcedBy ?? null, createdAt: now }；
 *    plan.policy_changed { planId, rev: rev + 1, policiesRev: policiesRev + 1, added: policy, removedPolicyId: null }
 *    → { ok: true, policyId, rev: rev + 1 }。在跑会话由看门狗 policies_behind 补发，这里不投递。
 *  - removePolicy(policyId) = POST /memory/policies/:policyId/remove：在 status 不是 done / cancelled 的计划里找；找不到 →
 *    { ok: false }；找到 → plan.policy_changed { rev + 1, policiesRev + 1, added: null, removedPolicyId } → { ok: true }。
 *  - addConvention({ text, paths?, topicId? }) = POST /memory/conventions：text 去空白为空 → 抛 MemoryCommandError('empty_text')；
 *    convention = { conventionId: newConventionId(), text, paths: paths ?? [], topicId: topicId ?? null, createdAt: now }；
 *    project.convention_changed { added: convention, removedConventionId: null } → { conventionId }。
 *  - removeConvention(conventionId)：当前没有这条（按第一节第 2 步折叠）→ { ok: false }；否则
 *    project.convention_changed { added: null, removedConventionId } → { ok: true }。
 *
 * 三、插话的会话（interjection.ts 第一条的补充）：handleCoworkPlan 转给 interject 时带上 caller.sessionId，
 *  interject 的输入给了 sessionId（不是 undefined）时 Interjection 带上 sessionId，否则不带这个字段（旧用例不变）。
 */
import type { DomainEvent, IsoTime, PlanId, ProjectId, ProjectMemoryView } from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import type { Projection } from './plan-projection.ts'
import type { PlanStore } from './plan-store.ts'

export interface ProjectMemoryInput {
  readonly now: IsoTime
  readonly projection: Pick<Projection, 'plans' | 'features' | 'tasks' | 'assignments' | 'inbox' | 'suspensions'>
  readonly events: readonly DomainEvent[]
}

export function projectMemoryView(_input: ProjectMemoryInput): ProjectMemoryView {
  throw new Error('projectMemoryView 尚未实现（tests/rules/project-memory.pending）')
}

export type MemoryCommandErrorCode = 'empty_text'

export class MemoryCommandError extends Error {
  readonly code: MemoryCommandErrorCode
  constructor(code: MemoryCommandErrorCode, message: string) {
    super(message)
    this.name = 'MemoryCommandError'
    this.code = code
  }
}

export interface MemoryCommandsDeps {
  readonly projectId: ProjectId
  readonly ports: Ports
  readonly store: PlanStore
  readonly newPolicyId: () => string
  readonly newConventionId: () => string
}

export interface AddPolicyResult {
  readonly ok: boolean
  readonly policyId: string | null
  readonly rev: number | null
}

export interface MemoryCommands {
  addPolicy(input: { readonly planId?: PlanId; readonly text: string; readonly enforcedBy?: string | null }): Promise<AddPolicyResult>
  removePolicy(policyId: string): Promise<{ readonly ok: boolean }>
  addConvention(input: { readonly text: string; readonly paths?: readonly string[]; readonly topicId?: string | null }): Promise<{ readonly conventionId: string }>
  removeConvention(conventionId: string): Promise<{ readonly ok: boolean }>
}

export function createMemoryCommands(_deps: MemoryCommandsDeps): MemoryCommands {
  const pending = (): never => {
    throw new Error('MemoryCommands 尚未实现（tests/rules/project-memory.pending）')
  }
  return { addPolicy: async () => pending(), removePolicy: async () => pending(), addConvention: async () => pending(), removeConvention: async () => pending() }
}
