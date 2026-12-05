/**
 * DAG 补丁预览的叠加数据（P5）：规则见 web/src/panel/patch-preview.ts 的文件头。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { PatchProposal, Task } from '../../src/protocol/index.ts'
import { patchOverlay } from '../../web/src/panel/patch-preview.ts'
import { feature, task } from '../fixtures/builders.ts'

const FEATURES = [feature('A'), feature('B', { dependsOn: ['A'] })]
const TASKS: Task[] = [
  task('T1', 'A', { status: 'done' }),
  task('T2', 'A', { dependsOn: ['T1'] }),
  task('T3', 'B', { status: 'pending', readySince: null }),
  task('T9', 'A', { status: 'cancelled' }),
]

function proposal(fields: Partial<PatchProposal>): PatchProposal {
  return {
    proposalId: 'PP1',
    planId: 'P1',
    patch: { planId: 'P1', baseRev: 1, reason: '拆分 T2', ops: [] },
    features: [],
    tasks: [],
    cancelledTaskIds: [],
    approvalReasons: ['manual'],
    issues: [],
    inboxItemId: 'I1',
    status: 'open',
    createdAt: '2026-12-05T06:00:00.000Z',
    resolvedAt: null,
    ...fields,
  }
}

test('补丁预览：拆分一个任务，新增、删除、边的增删', () => {
  const overlay = patchOverlay(
    FEATURES,
    TASKS,
    proposal({
      tasks: [
        task('T2a', 'A', { status: 'pending', dependsOn: ['T1'] }),
        task('T2b', 'A', { status: 'pending', dependsOn: ['T2a'] }),
      ],
      cancelledTaskIds: ['T2'],
    }),
  )
  assert.deepEqual(overlay.tasks.map((t) => t.taskId), ['T1', 'T2', 'T3', 'T9', 'T2a', 'T2b'])
  assert.deepEqual([...overlay.nodes], [['T2', 'removed'], ['T2a', 'added'], ['T2b', 'added']])
  assert.deepEqual(overlay.counts, { added: 2, changed: 0, removed: 1 })
  // T3 是 Feature B 的入口，前驱 = A 的末端任务：补丁前 T2，补丁后 T2b。
  assert.deepEqual(
    overlay.edges.map((e) => [e.from, e.to, e.via, e.diff]),
    [
      ['T2b', 'T3', 'feature', 'added'],
      ['T1', 'T2a', 'task', 'added'],
      ['T2a', 'T2b', 'task', 'added'],
      ['T1', 'T2', 'task', 'removed'],
      ['T2', 'T3', 'feature', 'removed'],
    ],
  )
})

test('补丁预览：改依赖的任务标为 changed，新 Feature 追加', () => {
  const overlay = patchOverlay(
    FEATURES,
    TASKS,
    proposal({
      features: [feature('C')],
      tasks: [task('T3', 'B', { status: 'pending', dependsOn: ['T1'] }), task('T4', 'C', { status: 'pending' })],
    }),
  )
  assert.deepEqual(overlay.features.map((f) => f.featureId), ['A', 'B', 'C'])
  assert.deepEqual([...overlay.nodes], [['T3', 'changed'], ['T4', 'added']])
  assert.deepEqual(
    overlay.edges.map((e) => [e.from, e.to, e.diff]),
    [
      ['T1', 'T2', 'kept'],
      ['T1', 'T3', 'added'],
      // T1 不在 Feature B 里，T3 仍是 B 的入口，Feature 依赖边保留。
      ['T2', 'T3', 'kept'],
    ],
  )
})
