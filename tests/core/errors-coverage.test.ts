/** 核心错误类型覆盖补齐（T-0068）：尚未实现的补丁入口抛 NotImplementedError。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import { NotImplementedError, createPlanStore } from '../../src/core/index.ts'

test('NotImplementedError：applyPatch 抛出的错误带可读消息与类名', async () => {
  const ports = createMemoryPorts('2026-12-05T06:00:00.000Z')
  const store = createPlanStore('proj', ports, { pathExists: () => true, newPlanId: () => 'P1' })
  await assert.rejects(
    async () => store.applyPatch({ planId: 'P1', baseRev: 1, reason: '重排', ops: [] }),
    (error: unknown) => {
      assert.ok(error instanceof NotImplementedError)
      assert.equal(error.name, 'NotImplementedError')
      assert.equal(error.message, '未实现：applyPatch')
      return true
    },
  )
})
