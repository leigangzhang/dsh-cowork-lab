/** task-state 变异补齐：转换表内的合法转换不能抛错（assertTransition 的正向分支）。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assertTransition } from '../../src/core/index.ts'

test('assertTransition：转换表内的转换不抛错', () => {
  assert.doesNotThrow(() => assertTransition('pending', 'ready'))
  assert.doesNotThrow(() => assertTransition('in_review', 'running'))
})
