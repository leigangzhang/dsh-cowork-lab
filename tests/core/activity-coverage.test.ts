/** 活动流覆盖补齐（T-0068）：撤回一条插话生成条目；找不到被撤回的插话时不生成。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_DOCUMENTS, EMPTY_PROJECTION, activityEntries } from '../../src/core/index.ts'
import type { DomainEvent } from '../../src/protocol/index.ts'

const AT = '2026-12-05T06:00:00.000Z'
let seq = 0
const ev = (type: DomainEvent['type'], payload: unknown, actor: DomainEvent['actor'] = 'plugin'): DomainEvent =>
  ({ seq: ++seq, at: AT, projectId: 'proj', type, actor, payload }) as DomainEvent

test('activityEntries：插话撤回 → 沿用被撤回插话的类别、原文与目标', () => {
  seq = 0
  const events = [
    ev('interjection.classified', {
      interjection: {
        interjectionId: 'IJ1',
        planId: 'P1',
        kind: 'request',
        text: '加\n导出',
        taskId: null,
        effect: { kind: 'replan_requested' },
        createdAt: AT,
      },
    }, 'master'),
    ev('interjection.revoked', { interjectionId: 'IJ1' }, 'user'),
    ev('interjection.revoked', { interjectionId: 'missing' }, 'user'),
  ]
  const entries = activityEntries(events, { plans: EMPTY_PROJECTION, documents: EMPTY_DOCUMENTS })
  assert.deepEqual(entries, [
    {
      seq: 2,
      at: AT,
      category: 'plan',
      label: '插话 · 撤回',
      text: '已撤回：加 导出',
      detail: '你',
      planId: 'P1',
      taskId: null,
      target: { kind: 'plan', planId: 'P1' },
    },
    {
      seq: 1,
      at: AT,
      category: 'plan',
      label: '插话 · 新需求',
      text: '加 导出',
      detail: '主会话 · 已交规划器',
      planId: 'P1',
      taskId: null,
      target: { kind: 'plan', planId: 'P1' },
    },
  ])
})
