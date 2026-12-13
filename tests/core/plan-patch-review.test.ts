/**
 * T-0075 等价复核：plan-patch 的深比较与同一补丁内的重复 Feature。
 * 规则见 src/core/plan-patch.ts 文件头第二、四节。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planPatch, type PatchInput } from '../../src/core/index.ts'
import type { FeatureDraft, PatchOp } from '../../src/protocol/index.ts'
import { feature, plan, task } from '../fixtures/builders.ts'

function input(overrides: Partial<PatchInput> = {}): PatchInput {
  return {
    plan: plan({ rev: 1, status: 'active', autonomy: 'auto' }),
    features: [],
    tasks: [],
    assignments: [],
    takenIds: new Set(),
    replans: 0,
    ...overrides,
  }
}

function patch(ops: readonly PatchOp[]) {
  return { planId: 'P1', baseRev: 1, reason: '测试补丁', ops }
}

function featureDraft(featureId: string): FeatureDraft {
  return { featureId, title: `Feature ${featureId}`, dependsOn: [], ownedScope: [] }
}

test('planPatch：updateContract 只有 objective 变了也要标记任务变化', () => {
  const outcome = planPatch(
    input({ features: [feature('F1')], tasks: [task('T1', 'F1')] }),
    patch([{ op: 'updateContract', taskId: 'T1', contract: { objective: '改后的目标' } }]),
    { pathExists: () => true },
  )
  assert.equal(outcome.issues.length, 0)
  assert.equal(outcome.result?.tasks.length, 1)
  assert.equal(outcome.result?.tasks[0]?.contract.objective, '改后的目标')
})

test('planPatch：同一补丁内重复 Feature 仍报补丁自己的 duplicate_id 文案', () => {
  const outcome = planPatch(
    input(),
    patch([{ op: 'add', features: [featureDraft('F2'), featureDraft('F2')], tasks: [] }]),
    { pathExists: () => true },
  )
  assert.equal(outcome.result, null)
  assert.deepEqual(
    outcome.issues.map((issue) => [issue.code, issue.severity, issue.message, [...issue.taskIds]]),
    [['duplicate_id', 'error', 'Feature id 已存在：F2', []]],
  )
})

test('planPatch：estimate 少一个可选键也要标记任务变化', () => {
  const outcome = planPatch(
    input({
      features: [feature('F1')],
      tasks: [task('T1', 'F1', { contract: { estimate: { size: 'M', tokens: 50_000, minutes: 10 } } })],
    }),
    patch([{ op: 'updateContract', taskId: 'T1', contract: { estimate: { size: 'M', tokens: 50_000 } } }]),
    { pathExists: () => true },
  )
  assert.equal(outcome.issues.length, 0)
  assert.equal(outcome.result?.tasks.length, 1)
  assert.equal(outcome.result?.tasks[0]?.contract.estimate.minutes, undefined)
})
