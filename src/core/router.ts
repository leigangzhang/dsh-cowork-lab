/**
 * 路由器：把一个已预留的任务送进合适的会话。纯函数，只做决定；投递由调用方经 SessionHost 执行。
 *
 * 规则（tests/rules/router.test.ts 的表格用例是规则的可执行版本，以用例为准）：
 *
 * A. Feature 已绑定主题（topicId 非空，且主题存在、未归档）——Feature 亲和，不另找主题：
 *    1. 主题正在运行回合 → wait(`busy`)；
 *    2. 有待评审 → wait(`pending_review`)；
 *    3. 在途改动路径与任务 inScope 相交 → wait(`path_conflict`)；
 *    4. 主题没有会话（sessionId=null）→ rotate(`no_session`，fromSessionId=null)；
 *    5. 上下文 ≥ rotation.softTokens，或已知窗口且 上下文 + 任务估算 + 安全余量 > 窗口 → rotate(`context_full`)；
 *    6. 否则 reuse(`feature_affinity`)。
 *    上下文用量为 null、或 runtime 里没有该主题时，按「空闲、放得下」处理；只读任务（inScope 为空）不查路径冲突。
 * B. 未绑定（或绑定的主题已归档、不存在）——按画像匹配：
 *    1. 候选分数来自现有结构化匹配（ROUTE_THRESHOLD=4、ROUTE_MARGIN=1）。只看存在且未归档的主题，
 *       按分数降序、topicId 升序；榜首 ≥ 4 且领先第二名 ≥ 1（没有第二名视为领先）才算命中。
 *    2. 未命中 → create(`no_match` 或 `ambiguous`，分不到 4 分为 no_match)。
 *    3. 命中但忙（running 或 pendingReview）→ create(`candidate_busy`)；
 *       路径冲突 → create(`candidate_conflict`)；上下文放不下（同 A4）→ create(`candidate_full`)；
 *       没有会话 → create(`candidate_busy`)。未绑定时不等待。
 *    4. 否则 reuse(`profile_match`)。
 * C. create 的画像：title = Feature 标题截到 24 个码点；scope = Feature 标题；ownedPaths = Feature.ownedScope。
 */
import type {
  Feature,
  RepoPath,
  RunParams,
  SessionId,
  Task,
  TopicId,
  TopicProfile,
  TopicRuntime,
} from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

/** 与 dsh-cowork src/domains/routing/routing.ts 一致。 */
export const ROUTE_THRESHOLD = 4
export const ROUTE_MARGIN = 1
export const TOPIC_TITLE_MAX_CODEPOINTS = 24

export interface RouteCandidateScore {
  readonly topicId: TopicId
  readonly score: number
}

export interface RouterInput {
  readonly task: Task
  readonly feature: Feature
  readonly topics: readonly TopicProfile[]
  readonly runtime: readonly TopicRuntime[]
  /** 现有结构化匹配器对本任务给出的分数；顺序不保证。 */
  readonly candidates: readonly RouteCandidateScore[]
  readonly params: {
    readonly rotation: RunParams['rotation']
    /** 估算之外的安全余量（token）。 */
    readonly safetyMarginTokens: number
  }
}

export type RouteReason =
  | 'feature_affinity'
  | 'profile_match'
  | 'no_match'
  | 'ambiguous'
  | 'candidate_busy'
  | 'candidate_conflict'
  | 'candidate_full'
  | 'context_full'
  | 'no_session'

export type RouteDecision =
  | { readonly kind: 'reuse'; readonly topicId: TopicId; readonly sessionId: SessionId; readonly reason: 'feature_affinity' | 'profile_match' }
  | {
      readonly kind: 'create'
      readonly profile: { readonly title: string; readonly scope: string; readonly ownedPaths: readonly RepoPath[] }
      readonly reason: 'no_match' | 'ambiguous' | 'candidate_busy' | 'candidate_conflict' | 'candidate_full'
    }
  | { readonly kind: 'rotate'; readonly topicId: TopicId; readonly fromSessionId: SessionId | null; readonly reason: 'context_full' | 'no_session' }
  | { readonly kind: 'wait'; readonly topicId: TopicId; readonly reason: 'busy' | 'pending_review' | 'path_conflict' }

export function routeTask(_input: RouterInput): RouteDecision {
  throw new NotImplementedError('routeTask')
}
