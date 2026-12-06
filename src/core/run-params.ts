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
 *
 * 四、项目级默认（P7，1.5.0；补 P2「项目级可改的默认」）：
 *    projectRunParamsDefaults(overrides) = { ...DEFAULT_RUN_PARAMS, ...overrides 里非 undefined 的键 }（浅合并）。
 *    视图与快照的「默认」都用它：effectiveRunParams(projectRunParamsDefaults(projection.projectRunParams), plan)。
 *    setProjectDefaults(patch)：issues = validateRunParams(patch)，非空 → { ok: false, rev: null, issues }，不写事件；
 *    patch 没有任何键 → { ok: true, rev: null, issues: [] }，不写事件；否则追加 project.run_params_changed
 *    { runParams: { ...当前 projectRunParams, ...patch 里非 undefined 的键 } }（actor 'user'），推送，{ ok: true, rev: null, issues: [] }。
 *    存在事件日志里（不是 KvStore），面板经 SSE 同步；P2 记的 KvStore 方案作废（面板拿不到变化通知）。
 */
import {
  AUTONOMY_LEVELS,
  DEFAULT_RUN_PARAMS,
  ROLES,
  type NewDomainEvent,
  type Plan,
  type PlanId,
  type ProjectId,
  type RunParams,
} from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { PlanCommandError } from './errors.ts'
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

export function effectiveRunParams(defaults: RunParams, plan: Plan): EffectiveRunParams {
  const overrides: Partial<RunParams> = {}
  const overridden: RunParamKey[] = []
  for (const key of RUN_PARAM_KEYS) {
    const value = plan.runParams[key]
    if (value === undefined) continue
    Object.assign(overrides, { [key]: value })
    overridden.push(key)
  }
  return { params: { ...defaults, ...overrides }, overridden }
}

export interface RunParamIssue {
  readonly field: string
  readonly code: 'out_of_range' | 'invalid'
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

function isIntegerInRange(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function isNonNegativeInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

export function validateRunParams(patch: Partial<RunParams>): readonly RunParamIssue[] {
  const issues: RunParamIssue[] = []
  const issue = (field: string, code: RunParamIssue['code']): void => {
    issues.push({ field, code })
  }

  for (const key of RUN_PARAM_KEYS) {
    if (patch[key] === undefined) continue
    switch (key) {
      case 'maxActiveTopics':
        if (!isIntegerInRange(patch.maxActiveTopics, 1, 10)) issue('maxActiveTopics', 'out_of_range')
        break
      case 'blackoutWindows':
        (patch.blackoutWindows ?? []).forEach((window, index) => {
          const valid = typeof window.from === 'string'
            && typeof window.to === 'string'
            && HHMM.test(window.from)
            && HHMM.test(window.to)
            && window.from !== window.to
          if (!valid) issue(`blackoutWindows[${index}]`, 'invalid')
        })
        break
      case 'utcOffsetMinutes':
        if (!isIntegerInRange(patch.utcOffsetMinutes, -720, 840)) issue('utcOffsetMinutes', 'out_of_range')
        break
      case 'models':
        for (const role of ROLES) {
          const value = patch.models?.[role]
          if (typeof value !== 'string' || value.trim() === '') issue(`models.${role}`, 'invalid')
        }
        break
      case 'autonomy':
        if (!(AUTONOMY_LEVELS as readonly string[]).includes(patch.autonomy ?? '')) issue('autonomy', 'invalid')
        break
      case 'budgets': {
        const budgets = patch.budgets
        if (budgets === undefined) break
        if (!isNonNegativeInteger(budgets.maxReplans)) issue('budgets.maxReplans', 'out_of_range')
        if (!isNonNegativeInteger(budgets.maxStallsPerTask)) issue('budgets.maxStallsPerTask', 'out_of_range')
        if (!isNonNegativeInteger(budgets.maxResetsPerTask)) issue('budgets.maxResetsPerTask', 'out_of_range')
        if (budgets.tokens !== null && !isPositiveInteger(budgets.tokens)) issue('budgets.tokens', 'out_of_range')
        if (budgets.wallClockMinutes !== null && !isPositiveInteger(budgets.wallClockMinutes)) {
          issue('budgets.wallClockMinutes', 'out_of_range')
        }
        break
      }
      case 'watchdogTickSeconds':
        if (!isIntegerInRange(patch.watchdogTickSeconds, 10, 600)) issue('watchdogTickSeconds', 'out_of_range')
        break
      case 'deadlines': {
        const deadlines = patch.deadlines
        if (deadlines === undefined) break
        if (!isIntegerInRange(deadlines.dispatchToStartMinutes, 1, 1440)) {
          issue('deadlines.dispatchToStartMinutes', 'out_of_range')
        }
        if (!isIntegerInRange(deadlines.heartbeatMinutes, 1, 1440)) issue('deadlines.heartbeatMinutes', 'out_of_range')
        if (!isIntegerInRange(deadlines.reportGraceMinutes, 1, 1440)) issue('deadlines.reportGraceMinutes', 'out_of_range')
        break
      }
      case 'rotation': {
        const rotation = patch.rotation
        if (rotation === undefined) break
        const softOk = isPositiveInteger(rotation.softTokens)
        const hardOk = isPositiveInteger(rotation.hardTokens)
        if (!softOk) issue('rotation.softTokens', 'out_of_range')
        if (!hardOk) issue('rotation.hardTokens', 'out_of_range')
        if (softOk && hardOk && rotation.softTokens >= rotation.hardTokens) issue('rotation', 'invalid')
        break
      }
    }
  }

  return issues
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
  /** P7：项目级默认（第四条）。 */
  setProjectDefaults(patch: Partial<RunParams>): Promise<SetRunParamsResult>
}

function definedKeys(patch: Partial<RunParams>): Partial<RunParams> | null {
  const defined: Partial<RunParams> = {}
  let changed = false
  for (const key of RUN_PARAM_KEYS) {
    const value = patch[key]
    if (value === undefined) continue
    Object.assign(defined, { [key]: value })
    changed = true
  }
  return changed ? defined : null
}

export function projectRunParamsDefaults(overrides: Partial<RunParams>): RunParams {
  const defined = definedKeys(overrides)
  return defined === null ? DEFAULT_RUN_PARAMS : { ...DEFAULT_RUN_PARAMS, ...defined }
}

export function createRunParamsCommand(deps: RunParamsDeps): RunParamsCommand {
  const { projectId, ports, store } = deps

  return {
    setRunParams: async (planId, patch) => {
      const snapshot = await store.snapshot()
      const plan = snapshot.plans.get(planId)
      if (plan === undefined) throw new PlanCommandError('unknown_plan', `计划不存在：${planId}`)

      const issues = validateRunParams(patch)
      if (issues.length > 0) return { ok: false, rev: null, issues }

      const defined: Partial<RunParams> = {}
      let changed = false
      for (const key of RUN_PARAM_KEYS) {
        const value = patch[key]
        if (value === undefined) continue
        Object.assign(defined, { [key]: value })
        changed = true
      }
      if (!changed) return { ok: true, rev: plan.rev, issues: [] }

      const rev = plan.rev + 1
      const event: NewDomainEvent = {
        at: ports.clock.now(),
        projectId,
        type: 'plan.run_params_changed',
        actor: 'user',
        payload: { planId, rev, runParams: { ...plan.runParams, ...defined } },
      }
      const written = await ports.events.append([event])
      for (const writtenEvent of written) ports.publisher.publish(projectId, { type: 'event', event: writtenEvent })
      return { ok: true, rev, issues: [] }
    },

    setProjectDefaults: async (patch) => {
      const issues = validateRunParams(patch)
      if (issues.length > 0) return { ok: false, rev: null, issues }
      const defined = definedKeys(patch)
      if (defined === null) return { ok: true, rev: null, issues: [] }
      const current = (await store.snapshot()).projectRunParams
      const written = await ports.events.append([{
        at: ports.clock.now(),
        projectId,
        type: 'project.run_params_changed',
        actor: 'user',
        payload: { runParams: { ...current, ...defined } },
      }])
      for (const writtenEvent of written) ports.publisher.publish(projectId, { type: 'event', event: writtenEvent })
      return { ok: true, rev: null, issues: [] }
    },
  }
}
