/**
 * 调度器：一轮调度 = 收集 ready 集 → 过滤硬约束 → 排序 → 预留。纯函数，同一项目串行调用。
 *
 * 规则（tests/rules/scheduler.test.ts 的表格用例是规则的可执行版本，以用例为准）：
 *
 * 1. 只看计划 status=active 的任务；其他计划里 pending / ready 的任务记 `plan_inactive`。
 * 2. 候选 = status 为 pending 或 ready 的任务，其他状态的任务不出现在输出里。依赖不满足记
 *    `deps_unmet`（ready 任务的依赖被重新打开时也一样）；pending 任务依赖满足就晋升（进
 *    `promotions`），本轮按 ready 继续参与。
 *    依赖满足 = dependsOn 里每个任务 status=done，且所属 Feature 的每个依赖 Feature
 *    满足「status=done，或它的未取消任务至少一个且全部 done」。
 * 3. 对 ready 任务依次检查，命中第一条即记为跳过原因：
 *    `gate_pending`（gate=pending，或 risk=high 且 gate≠passed）→
 *    `blackout`（now 落在任一 blackoutWindows 内，按 utcOffsetMinutes 换算本地时间，左闭右开，可跨午夜）。
 * 4. 剩下的任务排序：关键路径长度降序 → 计划 priority 降序 → readySince 升序（本轮晋升的按 now）→
 *    taskId 升序。关键路径长度 = 1 + 依赖它的未完成任务（直接依赖，或所在 Feature 依赖它的 Feature）
 *    的最大关键路径长度。
 * 5. 按序逐个预留，检查（命中即跳过）：
 *    `feature_serial`（同一 Feature 有任务处于活跃状态，或本轮已预留）→
 *    `path_locked`（inScope 与未释放 assignment 的 lockedPaths 或本轮已预留的写集合相交；只读任务免检）→
 *    `no_slot`（未释放 assignment 数 + 本轮预留数 ≥ maxActiveTopics）。
 * 6. 输出：promotions 按 taskId 升序；reservations 按预留顺序；skipped 按 taskId 升序。
 */
import type {
  Assignment,
  Feature,
  FeatureId,
  IsoTime,
  Plan,
  RepoPath,
  RunParams,
  Task,
  TaskId,
  TopicId,
} from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

export interface SchedulerInput {
  readonly now: IsoTime
  readonly params: Pick<RunParams, 'maxActiveTopics' | 'blackoutWindows' | 'utcOffsetMinutes'>
  readonly plans: readonly Plan[]
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
}

export const SKIP_REASONS = [
  'plan_inactive',
  'deps_unmet',
  'gate_pending',
  'blackout',
  'feature_serial',
  'path_locked',
  'no_slot',
] as const
export type SkipReason = (typeof SKIP_REASONS)[number]

export interface Reservation {
  readonly taskId: TaskId
  readonly featureId: FeatureId
  /** Feature 已绑定的主题；未绑定为 null，由路由器决定。 */
  readonly topicId: TopicId | null
  readonly lockedPaths: readonly RepoPath[]
}

export interface SchedulerDecision {
  readonly promotions: readonly TaskId[]
  readonly reservations: readonly Reservation[]
  readonly skipped: readonly { readonly taskId: TaskId; readonly reason: SkipReason }[]
}

export function scheduleRound(_input: SchedulerInput): SchedulerDecision {
  throw new NotImplementedError('scheduleRound')
}
