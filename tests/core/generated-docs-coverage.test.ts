/** 只读文档覆盖补齐（T-0068）：同一时刻的排序回退到 docId；行差异处理尾部增删。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_PROJECTION, generatedDocList, lineDiff, type Projection } from '../../src/core/index.ts'
import type { DomainEvent, TaskHandoff } from '../../src/protocol/index.ts'
import { message, plan } from '../fixtures/builders.ts'

const AT = '2026-12-10T10:00:00.000Z'

test('generatedDocList：at 相同时按 docId 升序', () => {
  const handoff: TaskHandoff = {
    summary: '完成',
    head: null,
    changedPaths: [],
    commands: [],
    openQuestions: [],
    outputs: [],
  }
  const projection: Projection = {
    ...EMPTY_PROJECTION,
    plans: new Map([['P1', plan({ planId: 'P1', updatedAt: AT, createdAt: AT })]]),
  }
  const events: DomainEvent[] = [{
    seq: 1,
    at: AT,
    projectId: 'proj',
    type: 'message.posted',
    actor: 'topic',
    payload: { message: message('M1', { taskId: null }), handoff },
  }]
  assert.deepEqual(
    generatedDocList({ projection, events }).map((summary) => summary.docId),
    ['handoff:M1', 'plan:P1'],
  )
})

test('lineDiff：较短的一侧结束后，尾部行按删除/新增补齐', () => {
  assert.deepEqual(lineDiff('a\nb\nc', 'a'), [
    { op: 'same', text: 'a' },
    { op: 'remove', text: 'b' },
    { op: 'remove', text: 'c' },
  ])
  assert.deepEqual(lineDiff('a', 'a\nb\nc'), [
    { op: 'same', text: 'a' },
    { op: 'add', text: 'b' },
    { op: 'add', text: 'c' },
  ])
})
