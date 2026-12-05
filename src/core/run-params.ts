/**
 * 运行参数（P2）：项目默认 / 本计划覆盖。面板「运行参数」与 `POST /plans/:planId/run-params` 的后端。
 * 规则以 tests/rules/run-params.test.ts 为准。
 *
 * 一、effectiveRunParams(defaults, plan)（纯函数）：params = { ...defaults, ...plan.runParams }（浅合并，嵌套对象整体替换；
 *    plan.runParams 里值为 undefined 的键不算覆盖）；overridden = RUN_PARAM_KEYS 里被覆盖的键，按 RUN_PARAM_KEYS 顺序。
 *
 * 二、validateRunParams(patch)（纯函数）：按 RUN_PARAM_KEYS 顺序检查 patch 里出现的键，嵌套字段按下面列出的顺序，
 *    每个不合格的字段一条 { field, code }（field 是点路径，数组下标写成 `[i]`）。整数 = Number.isInteger。
 *    - maxActiveTopics：整数 1–10，否则 out_of_range。
 *    - blackoutWindows：每一项 from、to 都匹配 `HH:MM`（00:00–23:59）且 from ≠ to，否则 `blackoutWindows[i]` invalid。
 *    - utcOffsetMinutes：整数 −720–840，否则 out_of_range。
 *    - models：master、planner、topic、reviewer 依次，去首尾空白后为空 → `models.<role>` invalid。
 *    - autonomy：不在 AUTONOMY_LEVELS → invalid。
 *    - budgets：maxReplans、maxStallsPerTask、maxResetsPerTask 依次，整数 ≥ 0，否则 out_of_range；
 *      tokens、wallClockMinutes 依次，null 或整数 ≥ 1，否则 out_of_range。
 *    - watchdogTickSeconds：整数 10–600，否则 out_of_range。
 *    - deadlines：dispatchToStartMinutes、heartbeatMinutes、reportGraceMinutes 依次，整数 1–1440，否则 out_of_range。
 *    - rotation：softTokens、hardTokens 依次，整数 ≥ 1，否则 out_of_range；两者都合格但 softTokens ≥ hardTokens → `rotation` invalid。
 *
 * 三、createRunParamsCommand(deps).setRunParams(planId, patch)：
 *    计划不存在 → 抛 PlanCommandError('unknown_plan')，不写事件。
 *    issues = validateRunParams(patch)；非空 → 返回 { ok: false, rev: null, issues }，不写事件。
 *    patch 没有任何键（或全是 undefined）→ 返回 { ok: true, rev: 当前 rev, issues: [] }，不写事件。
 *    否则追加一条 plan.run_params_changed { planId, rev: 当前 rev + 1, runParams: { ...plan.runParams, ...patch 里非 undefined 的键 } }
 *    （actor 'user'，at = clock.now()，projectId = deps.projectId），推送，返回 { ok: true, rev: 新 rev, issues: [] }。
 */
import type { Plan, PlanId, ProjectId, RunParams } from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'
import type { PlanStore } from './plan-store.ts'

export const RUN_PARAM_KEYS = [
  'maxActiveTopics',
  'blackoutWindows',
  'utcOffsetMinutes',
  'models',
  'autonomy',
  'budgets',
  'watchdogTickSeconds',
  'deadlines',
  'rotation',
] as const satisfies readonly (keyof RunParams)[]
export type RunParamKey = (typeof RUN_PARAM_KEYS)[number]

export interface EffectiveRunParams {
  readonly params: RunParams
  readonly overridden: readonly RunParamKey[]
}

export function effectiveRunParams(_defaults: RunParams, _plan: Plan): EffectiveRunParams {
  throw new NotImplementedError('effectiveRunParams')
}

export interface RunParamIssue {
  readonly field: string
  readonly code: 'out_of_range' | 'invalid'
}

export function validateRunParams(_patch: Partial<RunParams>): readonly RunParamIssue[] {
  throw new NotImplementedError('validateRunParams')
}

export interface RunParamsDeps {
  readonly projectId: ProjectId
  readonly ports: Ports
  readonly store: PlanStore
}

export interface SetRunParamsResult {
  readonly ok: boolean
  readonly rev: number | null
  readonly issues: readonly RunParamIssue[]
}

export interface RunParamsCommand {
  setRunParams(planId: PlanId, patch: Partial<RunParams>): Promise<SetRunParamsResult>
}

export function createRunParamsCommand(_deps: RunParamsDeps): RunParamsCommand {
  return {
    setRunParams: async () => {
      throw new NotImplementedError('setRunParams')
    },
  }
}
