/**
 * 计划草稿的确定性校验。纯函数；规则以 tests/rules/plan-validate.test.ts 的用例为准。
 *
 * 问题按 {@link PLAN_ISSUE_ORDER} 的顺序输出；同一类问题按 taskIds 的第一个元素升序（空列表排最前）。
 * 每条问题的 taskIds 自身升序。message 是给人看的，不在用例里比较。
 *
 * | code | 级别 | 规则 | taskIds |
 * |---|---|---|---|
 * | duplicate_id | error | featureId 或 taskId 在草稿里出现多于一次；每个重复的 id 一条 | 重复的 taskId；Feature 重复时为 [] |
 * | unknown_feature | error | 任务的 featureId 不在 features 里 | [该任务] |
 * | unknown_dependency | error | 任务 dependsOn 的 taskId 不存在（每个任务一条）；Feature dependsOn 的 featureId 不存在（每个 Feature 一条） | [该任务]；Feature 为 [] |
 * | cycle | error | 任务依赖图有环。图的边：任务 dependsOn；以及 Feature 依赖展开——Feature X 依赖 Y，则 X 的每个任务依赖 Y 的每个任务。不存在的端点忽略。整份计划只出一条 | 所有处在环上的任务（含自依赖） |
 * | glob_in_scope | error | 任务的 inScope 或 outOfScope 含 `*`、`?`、`[`、`]`（每个任务一条）；Feature 的 ownedScope 含 glob（每个 Feature 一条） | [该任务]；Feature 为 [] |
 * | too_many_tasks | error | 任务数 > PLAN_MAX_TASKS | [] |
 * | path_missing | warning | 任务 inScope 里有路径既不存在、其父目录也不存在（以 `/` 结尾的目录路径只看自己；含 glob 的路径不查）。根目录下的文件父目录视为存在。每个任务一条 | [该任务] |
 * | scope_overlap | warning | 两个任务可能并行（不同 Feature，且在依赖图里互不可达）而 inScope 相交（只读任务不算）。每对一条 | [两个任务] |
 * | high_risk_gate | warning | risk=high 的任务会强制人工门。每个任务一条 | [该任务] |
 *
 * 有 error 时拒绝入库；只有 warning 时入库，scope_overlap 的两方由调度器的路径锁自然串行。
 */
import type { PlanDraft, PlanIssue, RepoPath } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

export const PLAN_ISSUE_ORDER: readonly PlanIssue['code'][] = [
  'duplicate_id',
  'unknown_feature',
  'unknown_dependency',
  'cycle',
  'glob_in_scope',
  'too_many_tasks',
  'path_missing',
  'scope_overlap',
  'high_risk_gate',
]

export interface ValidationContext {
  /** 仓库里是否存在该路径；目录以 `/` 结尾传入。 */
  readonly pathExists: (path: RepoPath) => boolean
}

export function validatePlanDraft(_draft: PlanDraft, _context: ValidationContext): readonly PlanIssue[] {
  throw new NotImplementedError('validatePlanDraft')
}
