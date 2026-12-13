/**
 * replan 变异补充：replan 不传 taskIds 时按空列表处理。
 * 规则见 src/core/replan.ts 文件头第二节。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import { createPlanStore, replanAction } from '../../src/core/index.ts'
import { feature, plan, task } from '../fixtures/builders.ts'

const AT = '2026-12-05T06:00:00.000Z'

test('replanAction：taskIds 缺省时简报的相关任务为「无」', async () => {
  const ports = createMemoryPorts(AT)
  await ports.events.append([
    {
      at: AT,
      projectId: 'proj',
      type: 'plan.created',
      actor: 'plugin',
      payload: {
        plan: plan({ status: 'active', rev: 2, goal: '拆 T1' }),
        features: [feature('A')],
        tasks: [task('T1', 'A', { status: 'pending', readySince: null })],
      },
    },
  ])
  const store = createPlanStore('proj', ports, { pathExists: () => true, newPlanId: () => 'P9' })

  const result = await replanAction(store, { action: 'replan', planId: 'P1', reason: '拆 T1' })

  assert.equal(result.ok, true)
  assert.match(result.plannerBrief ?? '', /^相关任务：无$/m)
})
