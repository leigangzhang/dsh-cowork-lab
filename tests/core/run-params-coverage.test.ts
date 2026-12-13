/**
 * run-params 行覆盖：预算 / 截止时间的逐字段校验，以及补发失败不回滚事件、只记 console.warn。
 * 规则见 src/core/run-params.ts 文件头第二、五节。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import {
  DEFAULT_RUN_PARAMS,
  type Plan,
} from '../../src/protocol/index.ts'
import {
  createRunParamsCommand,
  EMPTY_PROJECTION,
  validateRunParams,
  type PlanStore,
} from '../../src/core/index.ts'
import { assignment, plan, task } from '../fixtures/builders.ts'

const START = '2026-12-05T06:00:00.000Z'

test('validateRunParams：budgets.maxStallsPerTask / wallClockMinutes 与 deadlines.heartbeatMinutes 越界逐条报出', () => {
  assert.deepEqual(
    validateRunParams({
      budgets: { ...DEFAULT_RUN_PARAMS.budgets, maxStallsPerTask: -1, wallClockMinutes: 0 },
    }).map((issue) => [issue.field, issue.code]),
    [
      ['budgets.maxStallsPerTask', 'out_of_range'],
      ['budgets.wallClockMinutes', 'out_of_range'],
    ],
  )

  assert.deepEqual(
    validateRunParams({
      deadlines: { ...DEFAULT_RUN_PARAMS.deadlines, heartbeatMinutes: 0 },
    }).map((issue) => [issue.field, issue.code]),
    [['deadlines.heartbeatMinutes', 'out_of_range']],
  )
})

function snapshotStore(current: Plan): PlanStore {
  return {
    snapshot: async () => ({
      ...EMPTY_PROJECTION,
      plans: new Map([[current.planId, current]]),
      tasks: new Map([['T1', task('T1', 'F')]]),
      assignments: new Map([['X1', assignment('X1', 'T1', { sessionId: 'S1', state: 'running' })]]),
    }),
    importPlan: async () => {
      throw new Error('unused')
    },
    setPlanStatus: async () => {
      throw new Error('unused')
    },
    applyPatch: async () => {
      throw new Error('unused')
    },
  }
}

test('setRunParams：补发运行参数失败只记 console.warn，事件照写、命令仍成功', async () => {
  const ports = createMemoryPorts(START)
  ports.sessions.prompt = async () => {
    throw new Error('会话已断开')
  }
  const store = snapshotStore(plan({ rev: 1 }))
  const command = createRunParamsCommand({ projectId: 'proj', ports, store })

  const warnings: unknown[][] = []
  const originalWarn = console.warn
  console.warn = (...args: unknown[]) => {
    warnings.push(args)
  }
  let result
  try {
    result = await command.setRunParams('P1', { maxActiveTopics: 5 })
  } finally {
    console.warn = originalWarn
  }

  assert.deepEqual(result, { ok: true, rev: 2, issues: [] })
  assert.deepEqual((await ports.events.read()).map((event) => event.type), ['plan.run_params_changed'])
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0]?.[0], '运行参数补发失败')
  assert.equal(warnings[0]?.[1], 'S1')
})
