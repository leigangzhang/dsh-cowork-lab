/**
 * plan-validate 变异补齐：同类问题的完整 taskIds 排序、空 taskIds 排最前、
 * 没有任务的 Feature 参与依赖展开时不报错。
 * 规则见 src/core/plan-validate.ts 文件头。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validatePlanDraft } from '../../src/core/index.ts'
import type { FeatureDraft, PlanDraft, TaskDraft } from '../../src/protocol/index.ts'
import { contract } from '../fixtures/builders.ts'

const ctx = { pathExists: () => true }

function fd(featureId: string, overrides: Partial<FeatureDraft> = {}): FeatureDraft {
  return { featureId, title: `Feature ${featureId}`, dependsOn: [], ownedScope: [], ...overrides }
}

function td(taskId: string, featureId: string, inScope: readonly string[] = []): TaskDraft {
  const { policiesRev: _policiesRev, ...rest } = contract({ inScope })
  return { taskId, featureId, title: `Task ${taskId}`, dependsOn: [], contract: rest }
}

function draft(tasks: readonly TaskDraft[], features: readonly FeatureDraft[]): PlanDraft {
  return { goal: '校验', features, tasks }
}

test('validatePlanDraft：同首元素的多任务问题按完整 taskIds 排序', () => {
  // 输入顺序让 (TA,TC) 先于 (TA,TB)；排序后应按第二个 id：TB 在 TC 前。
  const issues = validatePlanDraft(draft(
    [td('TA', 'FA', ['src/']), td('TC', 'FC', ['src/']), td('TB', 'FB', ['src/'])],
    [fd('FA'), fd('FB'), fd('FC')],
  ), ctx)
  assert.deepEqual(
    issues.filter((issue) => issue.code === 'scope_overlap').map((issue) => [...issue.taskIds]),
    [['TA', 'TB'], ['TA', 'TC'], ['TB', 'TC']],
  )
})

test('validatePlanDraft：同一类问题里空 taskIds 排最前', () => {
  const issues = validatePlanDraft(draft(
    [td('T1', 'F1', ['src/*'])],
    [fd('F1', { ownedScope: ['*'] })],
  ), ctx)
  assert.deepEqual(
    issues.filter((issue) => issue.code === 'glob_in_scope').map((issue) => [...issue.taskIds]),
    [[], ['T1']],
  )
})

test('validatePlanDraft：Feature 依赖展开时，没有任务的 Feature 不报错', () => {
  const issues = validatePlanDraft(draft([], [fd('F1', { dependsOn: ['F2'] }), fd('F2')]), ctx)
  assert.deepEqual(issues, [])
})

test('validatePlanDraft：Feature 依赖不存在的 Feature 时只报 unknown_dependency', () => {
  const issues = validatePlanDraft(draft([td('T1', 'F1')], [fd('F1', { dependsOn: ['F-missing'] })]), ctx)
  assert.deepEqual(issues.map((issue) => issue.code), ['unknown_dependency'])
})
