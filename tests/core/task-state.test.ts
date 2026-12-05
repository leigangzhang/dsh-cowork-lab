import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assertTransition, canTransition, IllegalTransitionError } from '../../src/core/index.ts'
import { TASK_STATUSES, TASK_TERMINAL_STATUSES, TASK_TRANSITIONS } from '../../src/protocol/index.ts'

test('主路径每一步都允许', () => {
  const main = ['pending', 'ready', 'reserved', 'dispatched', 'running', 'reported', 'in_review', 'merge_ready', 'done'] as const
  for (let i = 0; i < main.length - 1; i++) assert.ok(canTransition(main[i]!, main[i + 1]!), `${main[i]} → ${main[i + 1]}`)
})

test('needs_revision：in_review 回到 running', () => {
  assert.ok(canTransition('in_review', 'running'))
})

test('终态不能再转换', () => {
  for (const status of TASK_TERMINAL_STATUSES) assert.deepEqual(TASK_TRANSITIONS[status], [])
})

test('异常状态都能回到 ready 或被取消', () => {
  for (const status of ['blocked', 'suspect', 'replanning'] as const) {
    assert.ok(canTransition(status, 'ready'))
    assert.ok(canTransition(status, 'cancelled'))
  }
})

test('每个非终态都能被取消', () => {
  for (const status of TASK_STATUSES) {
    if ((TASK_TERMINAL_STATUSES as readonly string[]).includes(status)) continue
    assert.ok(canTransition(status, 'cancelled'), status)
  }
})

test('表外转换抛 IllegalTransitionError', () => {
  assert.throws(() => assertTransition('pending', 'running'), IllegalTransitionError)
  assert.throws(() => assertTransition('done', 'ready'), IllegalTransitionError)
})
