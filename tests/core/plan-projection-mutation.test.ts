/**
 * plan-projection 变异补充：plan.run_params_changed 未带 autonomy 时保留计划当前批准模式。
 * 规则见 src/core/plan-projection.ts 文件头。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_PROJECTION, projectEvents } from '../../src/core/index.ts'
import type { DomainEvent } from '../../src/protocol/index.ts'
import { plan } from '../fixtures/builders.ts'

const NOW = '2026-12-05T06:00:00.000Z'

function event(seq: number, type: DomainEvent['type'], payload: unknown): DomainEvent {
  return { seq, at: NOW, projectId: 'proj', type, actor: 'plugin', payload } as DomainEvent
}

test('projectEvents：plan.run_params_changed 载荷没有 autonomy 时保留计划当前值', () => {
  const base = {
    ...EMPTY_PROJECTION,
    seq: 1,
    plans: new Map([['P1', plan({ autonomy: 'auto', rev: 1 })]]),
  }

  const projection = projectEvents(base, [
    event(2, 'plan.run_params_changed', { planId: 'P1', rev: 2, runParams: { maxActiveTopics: 2 } }),
  ])

  assert.equal(projection.plans.get('P1')?.autonomy, 'auto')
  assert.equal(projection.plans.get('P1')?.rev, 2)
  assert.equal(projection.plans.get('P1')?.runParams.maxActiveTopics, 2)
})
