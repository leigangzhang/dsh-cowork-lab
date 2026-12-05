/**
 * 合并许可（P5，S5）：主题在 R5 合并锁内能否自行合并一个任务的改动。纯函数；规则以 tests/rules/merge-permit.test.ts 为准。
 *
 * mergePermit(request) → MergeDecision，三种结论：
 * - merge：主题可以自行合并。
 * - fix：退回主题自己处理（门禁、评审、HEAD 的问题），不打扰 master。
 * - escalate：上报。target = master（越界、跨主题交叉修改）或 user（高敏感，进收件箱 merge-high-risk）。
 *
 * 一、收集问题（reasons，按 MERGE_BLOCK_REASONS 的顺序，每种至多一次）：
 *    no_head         request.head 为 null 或空串。
 *    gates_missing   requiredGates 里有命令在 gates 里找不到（按 command 全等比较）。
 *    gates_failed    gates 里有 exitCode ≠ 0 的（不论是否在 requiredGates 里）。
 *    review_missing  task.contract.reviewPolicy ≠ none，且 review 为 null 或 review.head ≠ request.head。
 *    review_not_pass reviewPolicy ≠ none，review.head = request.head，且 verdict ≠ pass。
 *    out_of_scope    changedPaths 里有路径不在 feature.ownedScope 内（pathWithin）。
 *    cross_topic     越界路径里有落在其他 Feature 的 ownedScope 内（pathOverlaps），或与其他任务在途 assignment 的
 *                    lockedPaths 相交的（只看 otherFeatures / inFlight 里 featureId ≠ 本 Feature 的）。
 *    high_risk       task.contract.risk = high。
 *    reviewPolicy = none 时不检查评审；changedPaths 为空时不产生 out_of_scope / cross_topic。
 *
 * 二、结论（按此顺序取第一条命中的）：
 *    1. reasons 含 cross_topic 或 out_of_scope → escalate，target master。
 *    2. reasons 含 high_risk → escalate，target user。
 *    3. reasons 非空（只剩 no_head / gates_* / review_*）→ fix。
 *    4. 否则 → merge。
 *    任何结论都带上全部 reasons（merge 时为空）。
 *
 * 三、跨主题（crossTopic，只在 reasons 含 cross_topic 时非 null，否则为 null）：
 *    paths    = 越界且命中其他 Feature 或在途锁的 changedPaths，按 changedPaths 顺序。
 *    featureIds = 被命中的其他 Feature（ownedScope 命中的，加上命中在途锁的任务所属 Feature），按 otherFeatures 顺序，
 *               不在 otherFeatures 里的按 inFlight 顺序接在后面；去重。
 *    taskIds  = 命中锁的在途任务，按 inFlight 顺序。
 *    suggestion：taskIds 为空（对方 Feature 还没有在途任务）→ 'sequence'（让对方排在本任务之后，合并后对方再开工）；
 *               否则 → 'integration'（双方都在改，另开一个集成任务收口）。master 可以改选，这里只给默认建议。
 */
import type { Feature, FeatureId, RepoPath, Task, TaskId } from '../protocol/index.ts'
import { pathOverlaps, pathWithin } from './paths.ts'

export const MERGE_BLOCK_REASONS = [
  'no_head',
  'gates_missing',
  'gates_failed',
  'review_missing',
  'review_not_pass',
  'out_of_scope',
  'cross_topic',
  'high_risk',
] as const
export type MergeBlockReason = (typeof MERGE_BLOCK_REASONS)[number]

export interface MergeRequest {
  readonly task: Task
  readonly feature: Feature
  /** 要合并的主题分支 HEAD。 */
  readonly head: string | null
  /** 相对合并基线的改动路径（git diff --name-only）。 */
  readonly changedPaths: readonly RepoPath[]
  /** 在 head 上跑过的门禁命令。 */
  readonly gates: readonly { readonly command: string; readonly exitCode: number }[]
  /** 必须跑过且通过的门禁命令。 */
  readonly requiredGates: readonly string[]
  /** 最近一次评审；没有为 null。 */
  readonly review: { readonly head: string; readonly verdict: 'pass' | 'needs_revision' | 'fail' } | null
  /** 项目里其他未结束的 Feature（可以含本 Feature，按 featureId 排除）。 */
  readonly otherFeatures: readonly Pick<Feature, 'featureId' | 'ownedScope'>[]
  /** 其他任务的在途 assignment 锁（可以含本任务所属 Feature 的，按 featureId 排除）。 */
  readonly inFlight: readonly { readonly taskId: TaskId; readonly featureId: FeatureId; readonly lockedPaths: readonly RepoPath[] }[]
}

export interface CrossTopic {
  readonly paths: readonly RepoPath[]
  readonly featureIds: readonly FeatureId[]
  readonly taskIds: readonly TaskId[]
  readonly suggestion: 'sequence' | 'integration'
}

export type MergeDecision =
  | { readonly kind: 'merge'; readonly reasons: readonly []; readonly crossTopic: null }
  | { readonly kind: 'fix'; readonly reasons: readonly MergeBlockReason[]; readonly crossTopic: null }
  | {
      readonly kind: 'escalate'
      readonly target: 'master' | 'user'
      readonly reasons: readonly MergeBlockReason[]
      readonly crossTopic: CrossTopic | null
    }

export function mergePermit(request: MergeRequest): MergeDecision {
  const { task, feature, head, changedPaths, gates, requiredGates, review } = request
  const reviewPolicy = task.contract.reviewPolicy

  const missingGates = requiredGates.some((command) => !gates.some((gate) => gate.command === command))
  const failedGates = gates.some((gate) => gate.exitCode !== 0)
  const reviewMissing = reviewPolicy !== 'none' && (review === null || review.head !== head)
  const reviewNotPass = reviewPolicy !== 'none'
    && review !== null
    && review.head === head
    && review.verdict !== 'pass'

  const outOfScopePaths = changedPaths.filter((path) => !pathWithin(path, feature.ownedScope))
  const otherFeatureHits = (path: RepoPath): readonly FeatureId[] =>
    request.otherFeatures
      .filter((other) => other.featureId !== feature.featureId && other.ownedScope.some((scope) => pathOverlaps(path, scope)))
      .map((other) => other.featureId)
  const inFlightHits = (path: RepoPath): readonly TaskId[] =>
    request.inFlight
      .filter((assignment) => assignment.featureId !== feature.featureId
        && assignment.lockedPaths.some((lock) => pathOverlaps(path, lock)))
      .map((assignment) => assignment.taskId)
  const crossPaths = outOfScopePaths.filter((path) => otherFeatureHits(path).length > 0 || inFlightHits(path).length > 0)

  const reasons: MergeBlockReason[] = []
  if (head === null || head === '') reasons.push('no_head')
  if (missingGates) reasons.push('gates_missing')
  if (failedGates) reasons.push('gates_failed')
  if (reviewMissing) reasons.push('review_missing')
  if (reviewNotPass) reasons.push('review_not_pass')
  if (outOfScopePaths.length > 0) reasons.push('out_of_scope')
  if (crossPaths.length > 0) reasons.push('cross_topic')
  if (task.contract.risk === 'high') reasons.push('high_risk')

  let crossTopic: CrossTopic | null = null
  if (reasons.includes('cross_topic')) {
    const featureIds: FeatureId[] = []
    for (const other of request.otherFeatures) {
      if (other.featureId === feature.featureId) continue
      if (!crossPaths.some((path) => other.ownedScope.some((scope) => pathOverlaps(path, scope)))) continue
      if (!featureIds.includes(other.featureId)) featureIds.push(other.featureId)
    }
    const taskIds: TaskId[] = []
    for (const assignment of request.inFlight) {
      if (assignment.featureId === feature.featureId) continue
      if (!crossPaths.some((path) => assignment.lockedPaths.some((lock) => pathOverlaps(path, lock)))) continue
      if (!taskIds.includes(assignment.taskId)) taskIds.push(assignment.taskId)
      if (!featureIds.includes(assignment.featureId)) featureIds.push(assignment.featureId)
    }
    crossTopic = {
      paths: crossPaths,
      featureIds,
      taskIds,
      suggestion: taskIds.length === 0 ? 'sequence' : 'integration',
    }
  }

  if (reasons.includes('out_of_scope') || reasons.includes('cross_topic')) {
    return { kind: 'escalate', target: 'master', reasons, crossTopic }
  }
  if (reasons.includes('high_risk')) return { kind: 'escalate', target: 'user', reasons, crossTopic: null }
  if (reasons.length > 0) return { kind: 'fix', reasons, crossTopic: null }
  return { kind: 'merge', reasons: [], crossTopic: null }
}
