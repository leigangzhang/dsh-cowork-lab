/**
 * 运行参数：effectiveRunParams、validateRunParams 的表格用例 + setRunParams 的集成用例（内存端口 + 真实 PlanStore）。
 * 规则正文见 src/core/run-params.ts 的文件头。期望值是规则的定义，DSH 补实现时不得修改（见 AGENTS.md）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import {
  PlanCommandError,
  createPlanStore,
  createRunParamsCommand,
  effectiveRunParams,
  validateRunParams,
  type RunParamIssue,
} from '../../src/core/index.ts'
import { DEFAULT_RUN_PARAMS, type Autonomy, type PlanDraft, type RunParams } from '../../src/protocol/index.ts'
import { contract, plan } from '../fixtures/builders.ts'
import { ruleOptions } from './pending.ts'

const opts = ruleOptions('run-params')

// --- effectiveRunParams ------------------------------------------------------

test('运行参数：没有覆盖时就是项目默认', opts, () => {
  assert.deepEqual(effectiveRunParams(DEFAULT_RUN_PARAMS, plan()), { params: DEFAULT_RUN_PARAMS, overridden: [] })
})

test('运行参数：计划覆盖浅合并，overridden 按固定键序', opts, () => {
  const deadlines = { dispatchToStartMinutes: 3, heartbeatMinutes: 20, reportGraceMinutes: 5 }
  const r = effectiveRunParams(DEFAULT_RUN_PARAMS, plan({ runParams: { deadlines, maxActiveTopics: 1 } }))
  assert.deepEqual(r.params, { ...DEFAULT_RUN_PARAMS, maxActiveTopics: 1, deadlines })
  assert.deepEqual(r.overridden, ['maxActiveTopics', 'deadlines'])
})

test('运行参数：值为 undefined 的键不算覆盖', opts, () => {
  const r = effectiveRunParams(DEFAULT_RUN_PARAMS, plan({ runParams: { autonomy: undefined } as Partial<RunParams> }))
  assert.deepEqual(r, { params: DEFAULT_RUN_PARAMS, overridden: [] })
})

// --- validateRunParams -------------------------------------------------------

interface ValidateCase {
  readonly name: string
  readonly patch: Partial<RunParams>
  readonly expect: readonly RunParamIssue[]
}

const VALIDATE: readonly ValidateCase[] = [
  { name: '空补丁合格', patch: {}, expect: [] },
  { name: '完整的默认值合格', patch: DEFAULT_RUN_PARAMS, expect: [] },
  { name: '并发 0 越界', patch: { maxActiveTopics: 0 }, expect: [{ field: 'maxActiveTopics', code: 'out_of_range' }] },
  { name: '并发 11 越界', patch: { maxActiveTopics: 11 }, expect: [{ field: 'maxActiveTopics', code: 'out_of_range' }] },
  { name: '并发不是整数', patch: { maxActiveTopics: 2.5 }, expect: [{ field: 'maxActiveTopics', code: 'out_of_range' }] },
  {
    name: '时段格式不对、起止相同',
    patch: {
      blackoutWindows: [
        { from: '09:00', to: '11:30' },
        { from: '9:00', to: '11:00' },
        { from: '24:00', to: '01:00' },
        { from: '12:00', to: '12:00' },
      ],
    },
    expect: [
      { field: 'blackoutWindows[1]', code: 'invalid' },
      { field: 'blackoutWindows[2]', code: 'invalid' },
      { field: 'blackoutWindows[3]', code: 'invalid' },
    ],
  },
  { name: '时区偏移越界', patch: { utcOffsetMinutes: 900 }, expect: [{ field: 'utcOffsetMinutes', code: 'out_of_range' }] },
  {
    name: '模型 id 为空',
    patch: { models: { master: 'deepseek', planner: ' ', topic: '', reviewer: 'x' } },
    expect: [
      { field: 'models.planner', code: 'invalid' },
      { field: 'models.topic', code: 'invalid' },
    ],
  },
  { name: '自治档不认识', patch: { autonomy: 'yolo' as Autonomy }, expect: [{ field: 'autonomy', code: 'invalid' }] },
  {
    name: '预算：次数 ≥ 0，token 与墙钟为 null 或 ≥ 1',
    patch: { budgets: { maxReplans: -1, maxStallsPerTask: 0, maxResetsPerTask: 1.5, tokens: 0, wallClockMinutes: null } },
    expect: [
      { field: 'budgets.maxReplans', code: 'out_of_range' },
      { field: 'budgets.maxResetsPerTask', code: 'out_of_range' },
      { field: 'budgets.tokens', code: 'out_of_range' },
    ],
  },
  { name: '看门狗 tick 太短', patch: { watchdogTickSeconds: 5 }, expect: [{ field: 'watchdogTickSeconds', code: 'out_of_range' }] },
  {
    name: '看门狗时限 1–1440 分钟',
    patch: { deadlines: { dispatchToStartMinutes: 0, heartbeatMinutes: 15, reportGraceMinutes: 2000 } },
    expect: [
      { field: 'deadlines.dispatchToStartMinutes', code: 'out_of_range' },
      { field: 'deadlines.reportGraceMinutes', code: 'out_of_range' },
    ],
  },
  { name: '轮换线：软线必须低于强制线', patch: { rotation: { softTokens: 500_000, hardTokens: 500_000 } }, expect: [{ field: 'rotation', code: 'invalid' }] },
  {
    name: '轮换线：字段越界时不再比较先后',
    patch: { rotation: { softTokens: 0, hardTokens: 100 } },
    expect: [{ field: 'rotation.softTokens', code: 'out_of_range' }],
  },
  {
    name: '多个问题按键序',
    patch: { rotation: { softTokens: 2, hardTokens: 1 }, maxActiveTopics: 0, autonomy: 'x' as Autonomy },
    expect: [
      { field: 'maxActiveTopics', code: 'out_of_range' },
      { field: 'autonomy', code: 'invalid' },
      { field: 'rotation', code: 'invalid' },
    ],
  },
]

for (const c of VALIDATE) {
  test(`运行参数校验：${c.name}`, opts, () => {
    assert.deepEqual(validateRunParams(c.patch), c.expect)
  })
}

// --- setRunParams ------------------------------------------------------------

async function world() {
  const ports = createMemoryPorts('2026-12-05T06:00:00.000Z')
  const store = createPlanStore('proj', ports, { pathExists: () => true, newPlanId: () => 'plan-1' })
  const { policiesRev: _p, ...c } = contract({ inScope: ['src/'] })
  const draft: PlanDraft = {
    goal: '运行参数',
    features: [{ featureId: 'F1', title: 'F1', dependsOn: [], ownedScope: ['src/'] }],
    tasks: [{ taskId: 'T1', featureId: 'F1', title: 'T1', dependsOn: [], contract: c }],
  }
  assert.equal((await store.importPlan({ draft, sourceRef: 'x' })).planId, 'plan-1')
  ports.clock.set('2026-12-05T07:00:00.000Z')
  return { ports, store, cmd: createRunParamsCommand({ projectId: 'proj', ports, store }) }
}

test('运行参数命令：计划不存在 → unknown_plan，不写事件', opts, async () => {
  const w = await world()
  const head = await w.ports.events.head()
  await assert.rejects(w.cmd.setRunParams('nope', { maxActiveTopics: 2 }), (e: unknown) => e instanceof PlanCommandError && e.code === 'unknown_plan')
  assert.equal(await w.ports.events.head(), head)
})

test('运行参数命令：不合格 → 返回问题，不写事件', opts, async () => {
  const w = await world()
  const head = await w.ports.events.head()
  assert.deepEqual(await w.cmd.setRunParams('plan-1', { maxActiveTopics: 0 }), {
    ok: false,
    rev: null,
    issues: [{ field: 'maxActiveTopics', code: 'out_of_range' }],
  })
  assert.equal(await w.ports.events.head(), head)
})

test('运行参数命令：空补丁不写事件，返回当前 rev', opts, async () => {
  const w = await world()
  const head = await w.ports.events.head()
  assert.deepEqual(await w.cmd.setRunParams('plan-1', {}), { ok: true, rev: 1, issues: [] })
  assert.equal(await w.ports.events.head(), head)
})

test('运行参数命令：合格 → 写事件、推送，快照里 rev + 1 并合并覆盖', opts, async () => {
  const w = await world()
  const head = await w.ports.events.head()
  const published = w.ports.publisher.published.length
  assert.deepEqual(await w.cmd.setRunParams('plan-1', { maxActiveTopics: 1 }), { ok: true, rev: 2, issues: [] })
  assert.deepEqual(await w.cmd.setRunParams('plan-1', { autonomy: 'auto-low' }), { ok: true, rev: 3, issues: [] })
  const events = await w.ports.events.read(head)
  assert.deepEqual(
    events.map((e) => [e.type, e.actor, e.at, e.type === 'plan.run_params_changed' ? e.payload : null]),
    [
      ['plan.run_params_changed', 'user', '2026-12-05T07:00:00.000Z', { planId: 'plan-1', rev: 2, runParams: { maxActiveTopics: 1 } }],
      ['plan.run_params_changed', 'user', '2026-12-05T07:00:00.000Z', { planId: 'plan-1', rev: 3, runParams: { maxActiveTopics: 1, autonomy: 'auto-low' } }],
    ],
  )
  assert.equal(w.ports.publisher.published.length, published + 2)
  const p = (await w.store.snapshot()).plans.get('plan-1')
  assert.equal(p?.rev, 3)
  assert.deepEqual(p?.runParams, { maxActiveTopics: 1, autonomy: 'auto-low' })
  assert.equal(p?.updatedAt, '2026-12-05T07:00:00.000Z')
})
