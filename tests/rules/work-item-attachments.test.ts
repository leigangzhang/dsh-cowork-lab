import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import {
  createWorkItemCommands,
  projectWorkItems,
  workItemView,
  EMPTY_WORK_ITEMS,
  WorkItemError,
} from '../../src/core/index.ts'
import type { CommentAttachmentInput, WorkItem } from '../../src/protocol/index.ts'

const NOW = '2026-12-13T06:00:00.000Z'
const ITEM: WorkItem = {
  workItemId: 'W1', planId: 'P1', taskId: 'T1', title: '方案', path: 'docs/plan.md',
  kind: 'markdown', text: '# 方案\n', revision: 1, createdAt: NOW, updatedAt: NOW,
}
const FILE: CommentAttachmentInput = { name: 'a.png', mediaType: 'image/png', size: 10, url: 'data:image/png;base64,AA==' }
const ANCHOR = { revision: 1, quote: '方案', prefix: '# ', suffix: '\n', startLine: 1, endLine: 1, start: 2, end: 4 }

async function setup() {
  const ports = createMemoryPorts(NOW)
  await ports.events.append([{ at: NOW, projectId: 'proj', type: 'workitem.created', actor: 'topic', payload: { item: ITEM } }])
  const commands = createWorkItemCommands({
    projectId: 'proj', ports,
    newThreadId: () => 'TH', newCommentId: () => 'C', newSuggestionId: () => 'S',
    resolveSession: async () => null,
  })
  const comments = async () =>
    workItemView(projectWorkItems(EMPTY_WORK_ITEMS, await ports.events.read()), 'W1')?.threads[0]?.comments ?? []
  return { commands, comments }
}

test('批注附件：有附件时正文可以为空，attachmentId 按评论编号', async () => {
  const { commands, comments } = await setup()
  await commands.addAnnotation({ workItemId: 'W1', anchor: ANCHOR, body: ' ', author: 'user', attachments: [FILE] })
  await commands.reply({ threadId: 'TH', body: '见图', author: 'user' })
  const list = await comments()
  assert.equal(list[0]?.body, '')
  assert.deepEqual(list[0]?.attachments, [{ ...FILE, attachmentId: 'C-1' }])
  assert.equal(list[1]?.attachments, undefined)
})

test('批注附件：超个数、超大小、地址不接受都拒绝', async () => {
  const { commands } = await setup()
  for (const attachments of [
    Array.from({ length: 7 }, () => FILE),
    [{ ...FILE, size: 3 * 1024 * 1024 }],
    [{ ...FILE, url: 'javascript:alert(1)' }],
    [{ ...FILE, name: ' ' }],
  ]) {
    await assert.rejects(
      () => commands.addAnnotation({ workItemId: 'W1', anchor: ANCHOR, body: 'x', author: 'user', attachments }),
      (error: unknown) => error instanceof WorkItemError && error.code === 'bad_attachment',
    )
  }
})
