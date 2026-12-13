/**
 * plan-store 行覆盖：导入问题的完整列表排序，以及文档约定的 applyPatch 未实现错误。
 * 规则见 src/core/plan-store.ts 文件头。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import { createPlanStore, NotImplementedError } from '../../src/core/index.ts'
import type { FeatureDraft, PlanDraft, TaskDraft } from '../../src/protocol/index.ts'
import { contract } from '../fixtures/builders.ts'

function fd(featureId: string): FeatureDraft {
  return { featureId, title: `Feature ${featureId}`, dependsOn: [], ownedScope: [] }
}

function td(taskId: string, featureId: string): TaskDraft {
  const { policiesRev: _policiesRev, ...rest } = contract({ inScope: ['src/'] })
  return { taskId, featureId, title: `Task ${taskId}`, dependsOn: [], contract: rest }
}

test('importPlan：同类问题的 taskIds 首元素相同时按完整列表排序', async () => {
  const ports = createMemoryPorts('2026-12-05T06:00:00.000Z')
  const store = createPlanStore('proj', ports, { pathExists: () => true, newPlanId: () => 'P1' })
  const draft: PlanDraft = {
    goal: '排序',
    features: [fd('A'), fd('B'), fd('C')],
    tasks: [td('A1', 'A'), td('B1', 'B'), td('C1', 'C')],
  }

  const result = await store.importPlan({ draft, sourceRef: 'test' })
  assert.equal(result.planId, 'P1')
  assert.deepEqual(
    result.issues.map((issue) => [issue.code, [...issue.taskIds]]),
    [
      ['scope_overlap', ['A1', 'B1']],
      ['scope_overlap', ['A1', 'C1']],
      ['scope_overlap', ['B1', 'C1']],
    ],
  )
})

test('applyPatch：P5 之前调用抛 NotImplementedError，且不写事件', async () => {
  const ports = createMemoryPorts('2026-12-05T06:00:00.000Z')
  const store = createPlanStore('proj', ports, { pathExists: () => true, newPlanId: () => 'P1' })

  await assert.rejects(
    async () => store.applyPatch({ planId: 'P1', baseRev: 1, reason: '未实现', ops: [] }),
    (error: unknown) => error instanceof NotImplementedError,
  )
  assert.deepEqual(await ports.events.read(), [])
})
