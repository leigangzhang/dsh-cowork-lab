/**
 * 计划草稿与增量补丁：planner 子代理经 cowork_plan_submit 提交，导入外部计划经
 * cowork_plan(action=import) 提交，两者都先过插件的确定性校验再入库。
 */
import type {
  Autonomy,
  FeatureId,
  PlanBudgets,
  PlanId,
  RepoPath,
  RunParams,
  TaskContract,
  TaskId,
  TopicId,
} from './model.ts'

/** 草稿里的 Feature：id 由提交者给出（计划内唯一），插件不改写。 */
export interface FeatureDraft {
  readonly featureId: FeatureId
  readonly title: string
  readonly dependsOn: readonly FeatureId[]
  readonly ownedScope: readonly RepoPath[]
  /** 指定复用的主题；不指定由路由器决定。 */
  readonly topicId?: TopicId
}

/** 草稿里的 Task：契约里的 policiesRev 由插件在入库时填写。 */
export interface TaskDraft {
  readonly taskId: TaskId
  readonly featureId: FeatureId
  readonly title: string
  readonly dependsOn: readonly TaskId[]
  readonly contract: Omit<TaskContract, 'policiesRev'>
}

/** 一份完整计划。 */
export interface PlanDraft {
  readonly goal: string
  readonly autonomy?: Autonomy
  readonly budgets?: Partial<PlanBudgets>
  readonly runParams?: Partial<RunParams>
  readonly priority?: number
  readonly features: readonly FeatureDraft[]
  readonly tasks: readonly TaskDraft[]
}

/** 补丁操作。运行中的任务只有被显式 cancel 才停止。 */
export type PatchOp =
  | { readonly op: 'add'; readonly features?: readonly FeatureDraft[]; readonly tasks: readonly TaskDraft[] }
  | { readonly op: 'cancel'; readonly taskIds: readonly TaskId[]; readonly reason: string }
  | { readonly op: 'split'; readonly taskId: TaskId; readonly into: readonly TaskDraft[] }
  | { readonly op: 'merge'; readonly taskIds: readonly TaskId[]; readonly into: TaskDraft }
  | { readonly op: 'reorder'; readonly taskId: TaskId; readonly dependsOn: readonly TaskId[] }
  | { readonly op: 'reassign'; readonly taskId: TaskId; readonly featureId: FeatureId }
  | {
      readonly op: 'updateContract'
      readonly taskId: TaskId
      readonly contract: Partial<Omit<TaskContract, 'policiesRev'>>
    }

export interface PlanPatch {
  readonly planId: PlanId
  /** 补丁基于的计划版本；与当前版本不一致时整份拒绝（过期返回直接丢弃）。 */
  readonly baseRev: number
  /** 触发原因与证据摘要，写进活动事件。 */
  readonly reason: string
  readonly ops: readonly PatchOp[]
}

/** 插件校验发现的问题。`error` 拒绝入库；`warning` 入库但需要人工门或改为串行。 */
export interface PlanIssue {
  readonly severity: 'error' | 'warning'
  readonly code:
    | 'cycle'
    | 'unknown_dependency'
    | 'unknown_feature'
    | 'duplicate_id'
    | 'glob_in_scope'
    | 'path_missing'
    | 'scope_overlap'
    | 'too_many_tasks'
    | 'high_risk_gate'
    | 'stale_rev'
  readonly message: string
  readonly taskIds: readonly TaskId[]
}

/** 单计划任务数上限。 */
export const PLAN_MAX_TASKS = 40
