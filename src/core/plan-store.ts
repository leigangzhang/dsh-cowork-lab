/**
 * 计划存储：事件日志之上的投影与命令。
 *
 * - 读：从事件重建 Plan / Feature / Task / Assignment / Inbox 的当前视图（{@link projectEvents}）。
 * - 写：命令先做确定性校验（{@link validatePlanDraft}），通过后追加事件；不直接改快照。
 *
 * P0 只定接口；S1（P0 后端）补实现。
 */
import type {
  Assignment,
  DomainEvent,
  Feature,
  InboxItem,
  Plan,
  PlanDraft,
  PlanId,
  PlanIssue,
  PlanPatch,
  ProjectId,
  RepoPath,
  Task,
} from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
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

/** 纯函数：把事件按 seq 顺序折叠进投影。 */
export function projectEvents(_base: Projection, _events: readonly DomainEvent[]): Projection {
  throw new NotImplementedError('projectEvents')
}

export interface ValidationContext {
  /** 仓库里存在的路径；用于 path_missing 检查。 */
  readonly pathExists: (path: RepoPath) => boolean
}

/** 纯函数：计划草稿的确定性校验（无环、依赖存在、无 glob、路径存在、写集合重叠、任务数上限、高敏感人工门）。 */
export function validatePlanDraft(_draft: PlanDraft, _context: ValidationContext): readonly PlanIssue[] {
  throw new NotImplementedError('validatePlanDraft')
}

export interface PlanStore {
  snapshot(): Promise<Projection>
  importPlan(input: { readonly draft: PlanDraft; readonly sourceRef: string }): Promise<{ readonly planId: PlanId; readonly issues: readonly PlanIssue[] }>
  applyPatch(patch: PlanPatch): Promise<{ readonly rev: number | null; readonly issues: readonly PlanIssue[] }>
  setPlanStatus(planId: PlanId, to: Plan['status'], reason: string): Promise<void>
}

export function createPlanStore(_projectId: ProjectId, _ports: Ports): PlanStore {
  throw new NotImplementedError('createPlanStore')
}
