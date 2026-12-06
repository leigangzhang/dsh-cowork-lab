/**
 * cowork_work_item（P5）：主题提交建议、回复批注。规则正文见 src/core/work-item-tool.ts 的文件头。
 * 期望值是规则的定义，DSH 补实现时不得修改（见 AGENTS.md）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts, type MemoryPorts } from '../../src/adapters/memory/index.ts'
import {
  anchorFromRange,
  createWorkItemCommands,
  EMPTY_PROJECTION,
  EMPTY_WORK_ITEMS,
  handleWorkItemTool,
  projectEvents,
  projectWorkItems,
  type WorkItemToolDeps,
} from '../../src/core/index.ts'
import {
  WORK_ITEM_SUGGEST_MAX,
  type NewDomainEvent,
  type SuggestionDraft,
  type ToolCaller,
  type WorkItem,
} from '../../src/protocol/index.ts'
import { feature, plan, task } from '../fixtures/builders.ts'
import { ruleOptions } from './pending.ts'

const opts = ruleOptions('work-item-tool')
const START = '2026-12-05T06:00:00.000Z'
const DOC = '# 方案\n\n第一段：苹果很好。\n\n第二段：香蕉很甜。\n'

function doc(workItemId: string, taskId: string | null): WorkItem {
  return {
    workItemId,
    planId: taskId === null ? null : 'P1',
    taskId,
    title: '方案',
    path: `docs/${workItemId}.md`,
    kind: 'markdown',
    text: DOC,
    revision: 1,
    createdAt: START,
    updatedAt: START,
  }
}

const APPLE = anchorFromRange(DOC, DOC.indexOf('苹果'), DOC.indexOf('苹果') + 2, 1)
const BANANA = anchorFromRange(DOC, DOC.indexOf('香蕉'), DOC.indexOf('香蕉') + 2, 1)

const TOPIC_A: ToolCaller = { role: 'topic', sessionId: 's-1', delegationDepth: 0, topicId: 'topic-a' }
const TOPIC_B: ToolCaller = { role: 'topic', sessionId: 's-2', delegationDepth: 0, topicId: 'topic-b' }

/**
 * W1：任务 T1 的文档，T1 属于 Feature A（绑定 topic-a）。
 * W2：手动打开、没有任务的文档；批注 H2 已「让主题修改」投给会话 s-2。
 * W3：任务 T1 的另一份文档，没有批注。
 */
async function setup(): Promise<{ ports: MemoryPorts; deps: WorkItemToolDeps }> {
  const ports = createMemoryPorts(START)
  const ev = (type: NewDomainEvent['type'], payload: unknown): NewDomainEvent =>
    ({ at: START, projectId: 'proj', type, actor: 'plugin', payload }) as NewDomainEvent
  await ports.events.append([
    ev('plan.created', { plan: plan(), features: [feature('A', { topicId: 'topic-a' })], tasks: [task('T1', 'A', { status: 'done' })] }),
    ev('workitem.created', { item: doc('W1', 'T1') }),
    ev('workitem.created', { item: doc('W2', null) }),
    ev('workitem.created', { item: doc('W3', 'T1') }),
    ev('annotation.added', {
      thread: {
        threadId: 'H2',
        workItemId: 'W2',
        anchor: BANANA,
        element: null,
        anchorStatus: 'exact',
        comments: [{ commentId: 'c1', author: 'user', body: '换个说法', createdAt: START }],
        resolved: false,
        askedAt: null,
        askedSessionId: null,
        createdAt: START,
      },
    }),
    ev('annotation.asked', { threadId: 'H2', sessionId: 's-2' }),
  ])
  let s = 0
  let c = 0
  const commands = createWorkItemCommands({
    projectId: 'proj',
    ports,
    newThreadId: () => 'H-new',
    newCommentId: () => `C${++c}`,
    newSuggestionId: () => `S${++s}`,
    resolveSession: async () => null,
  })
  const deps: WorkItemToolDeps = {
    commands,
    workItems: async () => projectWorkItems(EMPTY_WORK_ITEMS, await ports.events.read()),
    plans: async () => projectEvents(EMPTY_PROJECTION, await ports.events.read()),
  }
  return { ports, deps }
}

function draft(anchor = APPLE, replacement = '梨', threadId: string | null = null): SuggestionDraft {
  return { anchor, replacement, rationale: '更准确', threadId }
}

test('cowork_work_item：门禁', opts, async () => {
  const { ports, deps } = await setup()
  const before = (await ports.events.read()).length
  for (const caller of [
    { ...TOPIC_A, role: 'master' as const },
    { ...TOPIC_A, delegationDepth: 1 },
  ]) {
    const result = await handleWorkItemTool(caller, { action: 'suggest', workItemId: 'W1', suggestions: [draft()] }, deps)
    assert.deepEqual(result, { ok: false, results: [], summary: '无权调用 cowork_work_item' })
  }
  assert.equal((await ports.events.read()).length, before)
})

test('cowork_work_item：绑定 Feature 的主题提交建议（任务已完成也可以）', opts, async () => {
  const { deps } = await setup()
  const result = await handleWorkItemTool(
    TOPIC_A,
    { action: 'suggest', workItemId: 'W1', suggestions: [draft(), draft(BANANA, '橙子')] },
    deps,
  )
  assert.deepEqual(result, {
    ok: true,
    results: [
      { index: 0, id: 'S1', error: null },
      { index: 1, id: 'S2', error: null },
    ],
    summary: '已提交 2 条建议，等用户在修订视图里处理。',
  })
  const items = await deps.workItems()
  const s1 = items.suggestions.get('S1')
  assert.equal(s1?.author, 'topic')
  assert.equal(s1?.replacement, '梨')
  assert.equal(s1?.rationale, '更准确')
  assert.equal(s1?.status, 'open')
})

test('cowork_work_item：被投过批注的会话可以改没有任务的文档', opts, async () => {
  const { deps } = await setup()
  const result = await handleWorkItemTool(
    TOPIC_B,
    { action: 'suggest', workItemId: 'W2', suggestions: [draft(BANANA, '橙子', 'H2')] },
    deps,
  )
  assert.equal(result.ok, true)
  assert.equal((await deps.workItems()).suggestions.get('S1')?.threadId, 'H2')
})

test('cowork_work_item：没有权限、工作项不存在、空列表、超量', opts, async () => {
  const { ports, deps } = await setup()
  const before = (await ports.events.read()).length
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_B, { action: 'suggest', workItemId: 'W3', suggestions: [draft(), draft()] }, deps),
    {
      ok: false,
      results: [
        { index: 0, id: null, error: 'not_permitted' },
        { index: 1, id: null, error: 'not_permitted' },
      ],
      summary: '无权修改工作项 W3',
    },
  )
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_A, { action: 'suggest', workItemId: 'W2', suggestions: [draft()] }, deps),
    { ok: false, results: [{ index: 0, id: null, error: 'not_permitted' }], summary: '无权修改工作项 W2' },
  )
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_A, { action: 'suggest', workItemId: 'W9', suggestions: [draft()] }, deps),
    { ok: false, results: [{ index: 0, id: null, error: 'unknown_item' }], summary: '工作项不存在：W9' },
  )
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_A, { action: 'suggest', workItemId: 'W1', suggestions: [] }, deps),
    { ok: false, results: [], summary: '没有建议' },
  )
  const many = Array.from({ length: WORK_ITEM_SUGGEST_MAX + 1 }, () => draft())
  const tooMany = await handleWorkItemTool(TOPIC_A, { action: 'suggest', workItemId: 'W1', suggestions: many }, deps)
  assert.equal(tooMany.ok, false)
  assert.equal(tooMany.results.length, WORK_ITEM_SUGGEST_MAX + 1)
  assert.ok(tooMany.results.every((r) => r.error === 'too_many' && r.id === null))
  assert.equal(tooMany.summary, `一次最多 ${WORK_ITEM_SUGGEST_MAX} 条建议`)
  assert.equal((await ports.events.read()).length, before)
})

test('cowork_work_item：逐条处理，被拒的不影响其他', opts, async () => {
  const { deps } = await setup()
  const stale = { ...APPLE, revision: 2 }
  const result = await handleWorkItemTool(
    TOPIC_A,
    {
      action: 'suggest',
      workItemId: 'W1',
      suggestions: [draft(stale), draft(), draft(APPLE, '苹果'), draft(APPLE, '梨', 'H9')],
    },
    deps,
  )
  assert.deepEqual(result, {
    ok: false,
    results: [
      { index: 0, id: null, error: 'stale_revision' },
      { index: 1, id: 'S1', error: null },
      { index: 2, id: null, error: 'no_change' },
      { index: 3, id: null, error: 'unknown_thread' },
    ],
    summary: '已提交 1 条，3 条被拒：#0 stale_revision、#2 no_change、#3 unknown_thread',
  })
  assert.equal((await deps.workItems()).suggestions.size, 1)
})

test('cowork_work_item：回复批注', opts, async () => {
  const { deps } = await setup()
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_B, { action: 'reply', threadId: 'H2', body: '已按建议模式改，见修订视图' }, deps),
    { ok: true, results: [{ index: 0, id: 'C1', error: null }], summary: '已回复' },
  )
  const thread = (await deps.workItems()).threads.get('H2')
  assert.equal(thread?.comments.at(-1)?.author, 'topic')
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_B, { action: 'reply', threadId: 'H2', body: '  ' }, deps),
    { ok: false, results: [{ index: 0, id: null, error: 'empty_body' }], summary: '回复被拒：empty_body' },
  )
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_A, { action: 'reply', threadId: 'H2', body: 'x' }, deps),
    { ok: false, results: [{ index: 0, id: null, error: 'not_permitted' }], summary: '无权回复批注 H2' },
  )
  assert.deepEqual(
    await handleWorkItemTool(TOPIC_A, { action: 'reply', threadId: 'H9', body: 'x' }, deps),
    { ok: false, results: [{ index: 0, id: null, error: 'unknown_thread' }], summary: '批注不存在：H9' },
  )
})
