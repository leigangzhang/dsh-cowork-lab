/**
 * 工作项投影与命令（P4，模块 work-item）。规则正文见 src/core/work-item.ts 的文件头。
 * 期望值是规则的定义，DSH 补实现时不得修改（见 AGENTS.md）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts, type MemoryPorts } from '../../src/adapters/memory/index.ts'
import {
  anchorFromRange,
  createWorkItemCommands,
  EMPTY_WORK_ITEMS,
  ProjectionError,
  projectWorkItems,
  WorkItemError,
  workItemView,
  type WorkItemCommands,
  type WorkItemErrorCode,
  type WorkItemProjection,
} from '../../src/core/index.ts'
import type {
  AnnotationThread,
  DomainEvent,
  EventPayloads,
  EventType,
  SessionId,
  Suggestion,
  TextAnchor,
  WorkItem,
} from '../../src/protocol/index.ts'
import { ruleOptions } from './pending.ts'

const opts = ruleOptions('work-item')
const T0 = Date.parse('2026-12-05T06:00:00.000Z')
const at = (min: number): string => new Date(T0 + min * 60_000).toISOString()

const DOC = '# 方案\n\n第一段：苹果很好。\n\n第二段：香蕉很甜。\n'
const APPLE = DOC.indexOf('苹果')
const BANANA = DOC.indexOf('香蕉很甜')

function item(overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    workItemId: 'W1',
    planId: 'P1',
    taskId: 'T1',
    title: '方案',
    path: 'docs/plan.md',
    kind: 'markdown',
    text: DOC,
    revision: 1,
    createdAt: at(0),
    updatedAt: at(0),
    ...overrides,
  }
}

function thread(threadId: string, anchor: TextAnchor, createdAt = at(1)): AnnotationThread {
  return {
    threadId,
    workItemId: 'W1',
    anchor,
    element: null,
    anchorStatus: 'exact',
    comments: [{ commentId: `${threadId}-c1`, author: 'user', body: '看这里', createdAt }],
    resolved: false,
    askedAt: null,
    askedSessionId: null,
    createdAt,
  }
}

function suggestion(suggestionId: string, anchor: TextAnchor, replacement: string): Suggestion {
  return {
    suggestionId,
    workItemId: 'W1',
    threadId: null,
    anchor,
    replacement,
    author: 'topic',
    rationale: '',
    status: 'open',
    createdAt: at(1),
    resolvedAt: null,
  }
}

function ev<K extends EventType>(seq: number, type: K, payload: EventPayloads[K]): DomainEvent {
  return { seq, at: at(seq), projectId: 'proj', type, actor: 'user', payload } as DomainEvent
}

function project(events: readonly DomainEvent[], base: WorkItemProjection = EMPTY_WORK_ITEMS): WorkItemProjection {
  return projectWorkItems(base, events)
}

const APPLE_ANCHOR = (): TextAnchor => anchorFromRange(DOC, APPLE, APPLE + 2, 1)
const BANANA_ANCHOR = (): TextAnchor => anchorFromRange(DOC, BANANA, BANANA + 4, 1)

// ---------------------------------------------------------------------------
// 投影
// ---------------------------------------------------------------------------

test('工作项投影：创建后可读视图；非工作项事件只推进 seq', opts, () => {
  const p = project([
    ev(1, 'workitem.created', { item: item() }),
    ev(2, 'timer.cleared', { timerId: 'x' }),
  ])
  assert.equal(p.seq, 2)
  assert.deepEqual(workItemView(p, 'W1'), { item: item(), threads: [], suggestions: [], elementSuggestions: [], confirmedRevision: null })
  assert.equal(workItemView(p, 'nope'), null)
})

test('工作项投影：版本号不连续、重复 id、seq 回退都抛错', opts, () => {
  const created = ev(1, 'workitem.created', { item: item() })
  const cases: readonly [number, readonly DomainEvent[]][] = [
    [2, [created, ev(2, 'workitem.revised', { workItemId: 'W1', revision: 3, text: 'x', source: 'user' })]],
    [2, [created, ev(2, 'workitem.created', { item: item() })]],
    [2, [created, ev(2, 'annotation.replied', { threadId: 'nope', comment: { commentId: 'c', author: 'user', body: 'x', createdAt: at(2) } })]],
    [1, [created, ev(1, 'timer.cleared', { timerId: 'x' })]],
  ]
  for (const [seq, events] of cases) {
    assert.throws(() => project(events), (e: unknown) => e instanceof ProjectionError && e.seq === seq)
  }
})

test('工作项投影：改版后批注重定位（moved / stale），视图按行排序', opts, () => {
  const base = project([
    ev(1, 'workitem.created', { item: item() }),
    ev(2, 'annotation.added', { thread: thread('B', BANANA_ANCHOR(), at(1)) }),
    ev(3, 'annotation.added', { thread: thread('A', APPLE_ANCHOR(), at(2)) }),
  ])
  assert.deepEqual(workItemView(base, 'W1')?.threads.map((t) => t.threadId), ['A', 'B'])

  const moved = project([ev(4, 'workitem.revised', { workItemId: 'W1', revision: 2, text: `前言\n${DOC}`, source: 'user' })], base)
  const a = moved.threads.get('A')!
  assert.equal(a.anchorStatus, 'moved')
  assert.equal(a.anchor?.startLine, 4)
  assert.equal(a.anchor?.revision, 2)
  assert.equal(moved.items.get('W1')?.revision, 2)
  assert.equal(moved.items.get('W1')?.updatedAt, at(4))

  const gone = project([ev(5, 'workitem.revised', { workItemId: 'W1', revision: 3, text: '# 方案\n\n第二段：香蕉很甜。\n', source: 'user' })], moved)
  assert.equal(gone.threads.get('A')?.anchorStatus, 'stale')
  assert.deepEqual(gone.threads.get('A')?.anchor, a.anchor)
  assert.equal(gone.threads.get('B')?.anchorStatus, 'moved')
})

test('工作项投影：改版后找不到原文的待处理建议变 stale，已处理的不动', opts, () => {
  const p = project([
    ev(1, 'workitem.created', { item: item() }),
    ev(2, 'suggestion.proposed', { suggestion: suggestion('s1', APPLE_ANCHOR(), '梨') }),
    ev(3, 'suggestion.proposed', { suggestion: suggestion('s2', BANANA_ANCHOR(), '香蕉不甜') }),
    ev(4, 'suggestion.resolved', { suggestionId: 's2', status: 'rejected' }),
    ev(5, 'workitem.revised', { workItemId: 'W1', revision: 2, text: '# 方案\n', source: 'user' }),
  ])
  assert.equal(p.suggestions.get('s1')?.status, 'stale')
  assert.equal(p.suggestions.get('s1')?.resolvedAt, at(5))
  assert.equal(p.suggestions.get('s2')?.status, 'rejected')
  assert.equal(p.suggestions.get('s2')?.resolvedAt, at(4))
  assert.throws(
    () => project([ev(6, 'suggestion.resolved', { suggestionId: 's1', status: 'accepted' })], p),
    (e: unknown) => e instanceof ProjectionError && e.seq === 6,
  )
})

test('工作项投影：回复、解决、让主题修改', opts, () => {
  const p = project([
    ev(1, 'workitem.created', { item: item() }),
    ev(2, 'annotation.added', { thread: thread('A', APPLE_ANCHOR()) }),
    ev(3, 'annotation.replied', { threadId: 'A', comment: { commentId: 'c2', author: 'topic', body: '好', createdAt: at(3) } }),
    ev(4, 'annotation.asked', { threadId: 'A', sessionId: 'S1' }),
    ev(5, 'annotation.resolved', { threadId: 'A', resolved: true }),
  ])
  const a = p.threads.get('A')!
  assert.deepEqual(a.comments.map((c) => c.commentId), ['A-c1', 'c2'])
  assert.equal(a.askedAt, at(4))
  assert.equal(a.askedSessionId, 'S1')
  assert.equal(a.resolved, true)
})

// ---------------------------------------------------------------------------
// 命令
// ---------------------------------------------------------------------------

interface World {
  readonly ports: MemoryPorts
  readonly cmd: WorkItemCommands
  session: SessionId | null
}

async function world(): Promise<World> {
  const ports = createMemoryPorts(at(10))
  let threads = 0
  let comments = 0
  let suggestions = 0
  await ports.events.append([{ at: at(0), projectId: 'proj', type: 'workitem.created', actor: 'topic', payload: { item: item() } }])
  const w: World = {
    ports,
    session: 'S1',
    cmd: createWorkItemCommands({
      projectId: 'proj',
      ports,
      newThreadId: () => `TH${++threads}`,
      newCommentId: () => `C${++comments}`,
      newSuggestionId: () => `SG${++suggestions}`,
      resolveSession: async () => w.session,
    }),
  }
  const s1 = await ports.sessions.createTopicSession({ topicId: 'topic-1', title: 't', seed: 'seed' })
  assert.equal(s1, 'mem-session-1')
  w.session = s1
  return w
}

async function newEvents(w: World, run: () => Promise<unknown>): Promise<readonly DomainEvent[]> {
  const head = await w.ports.events.head()
  await run()
  return w.ports.events.read(head)
}

async function rejects(run: () => Promise<unknown>, code: WorkItemErrorCode): Promise<void> {
  await assert.rejects(run, (e: unknown) => e instanceof WorkItemError && e.code === code, code)
}

async function view(w: World): Promise<NonNullable<ReturnType<typeof workItemView>>> {
  const v = workItemView(projectWorkItems(EMPTY_WORK_ITEMS, await w.ports.events.read()), 'W1')
  assert.ok(v !== null)
  return v
}

test('工作项命令：加批注写一条事件并推送', opts, async () => {
  const w = await world()
  const published = w.ports.publisher.published.length
  let threadId = ''
  const events = await newEvents(w, async () => {
    threadId = (await w.cmd.addAnnotation({ workItemId: 'W1', anchor: APPLE_ANCHOR(), body: '  换成梨？ ', author: 'user' })).threadId
  })
  assert.equal(threadId, 'TH1')
  assert.equal(events.length, 1)
  const e = events[0]!
  assert.equal(e.type, 'annotation.added')
  assert.equal(e.actor, 'user')
  assert.equal(e.at, at(10))
  assert.deepEqual(e.payload, {
    thread: {
      threadId: 'TH1',
      workItemId: 'W1',
      anchor: APPLE_ANCHOR(),
      element: null,
      anchorStatus: 'exact',
      comments: [{ commentId: 'C1', author: 'user', body: '换成梨？', createdAt: at(10) }],
      resolved: false,
      askedAt: null,
      askedSessionId: null,
      createdAt: at(10),
    },
  })
  assert.equal(w.ports.publisher.published.length, published + 1)
})

test('工作项命令：加批注的拒绝条件按顺序', opts, async () => {
  const w = await world()
  await rejects(() => w.cmd.addAnnotation({ workItemId: 'nope', anchor: APPLE_ANCHOR(), body: '', author: 'user' }), 'unknown_item')
  await rejects(() => w.cmd.addAnnotation({ workItemId: 'W1', anchor: { ...APPLE_ANCHOR(), revision: 9 }, body: '  ', author: 'user' }), 'empty_body')
  await rejects(() => w.cmd.addAnnotation({ workItemId: 'W1', anchor: { ...APPLE_ANCHOR(), revision: 9 }, body: 'x', author: 'user' }), 'stale_revision')
  await rejects(() => w.cmd.addAnnotation({ workItemId: 'W1', anchor: { ...APPLE_ANCHOR(), quote: '榴莲' }, body: 'x', author: 'user' }), 'anchor_not_found')
  assert.equal(await w.ports.events.head(), 1)
})

test('工作项命令：回复与解决', opts, async () => {
  const w = await world()
  const { threadId } = await w.cmd.addAnnotation({ workItemId: 'W1', anchor: APPLE_ANCHOR(), body: '问', author: 'user' })
  assert.deepEqual(await w.cmd.reply({ threadId, body: '答', author: 'topic' }), { commentId: 'C2' })
  await w.cmd.resolveThread({ threadId, resolved: true })
  const t = (await view(w)).threads[0]!
  assert.deepEqual(t.comments.map((c) => [c.author, c.body]), [['user', '问'], ['topic', '答']])
  assert.equal(t.resolved, true)
  await rejects(() => w.cmd.reply({ threadId: 'nope', body: 'x', author: 'user' }), 'unknown_thread')
  await rejects(() => w.cmd.reply({ threadId, body: ' ', author: 'user' }), 'empty_body')
  await rejects(() => w.cmd.resolveThread({ threadId: 'nope', resolved: true }), 'unknown_thread')
})

test('工作项命令：让主题修改先排队投递，再记事件', opts, async () => {
  const w = await world()
  const { threadId } = await w.cmd.addAnnotation({ workItemId: 'W1', anchor: APPLE_ANCHOR(), body: '换成梨', author: 'user' })
  await w.cmd.reply({ threadId, body: '顺便统一标点', author: 'user' })
  const events = await newEvents(w, async () => {
    assert.deepEqual(await w.cmd.askTopic({ threadId }), { sessionId: 'mem-session-1' })
  })
  const inbox = w.ports.sessions.sessions.get('mem-session-1')!.inbox
  assert.deepEqual(inbox[inbox.length - 1], {
    hostMessageId: inbox[inbox.length - 1]!.hostMessageId,
    mode: 'queue',
    text: '【批注】方案 第 3 行「苹果」：顺便统一标点\n请用 cowork_work_item 的 suggest 提交建议：只提建议，不要直接改文件。',
  })
  assert.deepEqual(events.map((e) => [e.type, e.payload]), [['annotation.asked', { threadId, sessionId: 'mem-session-1' }]])

  w.session = null
  const before = inbox.length
  await rejects(() => w.cmd.askTopic({ threadId }), 'no_session')
  assert.equal(inbox.length, before)
})

test('工作项命令：提建议的拒绝条件', opts, async () => {
  const w = await world()
  const base = { workItemId: 'W1', author: 'topic' as const, threadId: null, rationale: '' }
  await rejects(() => w.cmd.propose({ ...base, workItemId: 'nope', anchor: APPLE_ANCHOR(), replacement: '梨' }), 'unknown_item')
  await rejects(() => w.cmd.propose({ ...base, threadId: 'nope', anchor: APPLE_ANCHOR(), replacement: '梨' }), 'unknown_thread')
  await rejects(() => w.cmd.propose({ ...base, anchor: { ...APPLE_ANCHOR(), revision: 2 }, replacement: '梨' }), 'stale_revision')
  await rejects(() => w.cmd.propose({ ...base, anchor: { ...APPLE_ANCHOR(), quote: '榴莲' }, replacement: '梨' }), 'anchor_not_found')
  await rejects(() => w.cmd.propose({ ...base, anchor: APPLE_ANCHOR(), replacement: '苹果' }), 'no_change')
  assert.equal(await w.ports.events.head(), 1)
})

test('工作项命令：接受建议改文档并重定位其他批注；不能再处理', opts, async () => {
  const w = await world()
  const { threadId } = await w.cmd.addAnnotation({ workItemId: 'W1', anchor: BANANA_ANCHOR(), body: '甜度？', author: 'user' })
  const { suggestionId } = await w.cmd.propose({
    workItemId: 'W1',
    anchor: APPLE_ANCHOR(),
    replacement: '红苹果',
    author: 'topic',
    threadId: null,
    rationale: '更具体',
  })
  assert.equal(suggestionId, 'SG1')
  const events = await newEvents(w, async () => {
    assert.deepEqual(await w.cmd.resolveSuggestion({ suggestionId, accept: true }), { revision: 2 })
  })
  assert.deepEqual(events.map((e) => e.type), ['suggestion.resolved', 'workitem.revised'])
  assert.deepEqual(events[1]!.payload, { workItemId: 'W1', revision: 2, text: DOC.replace('苹果', '红苹果'), source: 'suggestion' })
  const v = await view(w)
  assert.equal(v.suggestions[0]!.status, 'accepted')
  assert.equal(v.threads[0]!.threadId, threadId)
  assert.equal(v.threads[0]!.anchorStatus, 'moved')
  await rejects(() => w.cmd.resolveSuggestion({ suggestionId, accept: false }), 'not_open')
  await rejects(() => w.cmd.resolveSuggestion({ suggestionId: 'nope', accept: true }), 'unknown_suggestion')
})

test('工作项命令：拒绝建议不改文档', opts, async () => {
  const w = await world()
  const { suggestionId } = await w.cmd.propose({ workItemId: 'W1', anchor: APPLE_ANCHOR(), replacement: '梨', author: 'topic', threadId: null, rationale: '' })
  assert.deepEqual(await w.cmd.resolveSuggestion({ suggestionId, accept: false }), { revision: 1 })
  const v = await view(w)
  assert.equal(v.item.text, DOC)
  assert.equal(v.suggestions[0]!.status, 'rejected')
})

test('工作项命令：用户改版；版本不对或内容没变被拒；重叠的待处理建议失效', opts, async () => {
  const w = await world()
  await w.cmd.propose({ workItemId: 'W1', anchor: APPLE_ANCHOR(), replacement: '梨', author: 'topic', threadId: null, rationale: '' })
  await rejects(() => w.cmd.revise({ workItemId: 'nope', baseRevision: 1, text: 'x', source: 'user' }), 'unknown_item')
  await rejects(() => w.cmd.revise({ workItemId: 'W1', baseRevision: 2, text: 'x', source: 'user' }), 'stale_revision')
  await rejects(() => w.cmd.revise({ workItemId: 'W1', baseRevision: 1, text: DOC, source: 'user' }), 'no_change')
  const events = await newEvents(w, async () => {
    assert.deepEqual(await w.cmd.revise({ workItemId: 'W1', baseRevision: 1, text: DOC.replace('苹果', '桃子'), source: 'user' }), { revision: 2 })
  })
  assert.equal(events[0]!.actor, 'user')
  assert.equal((await view(w)).suggestions[0]!.status, 'stale')
})
