/**
 * cowork_work_item 的 suggest_elements（P6，模块 work-item-tool-elements）。规则正文见 src/core/work-item-tool.ts 文件头第 5 条。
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
  serializeCanvasScene,
  type WorkItemToolDeps,
} from '../../src/core/index.ts'
import {
  WORK_ITEM_ELEMENT_CHANGES_MAX,
  type CanvasElement,
  type ElementChange,
  type NewDomainEvent,
  type ToolCaller,
  type WorkItem,
} from '../../src/protocol/index.ts'
import { feature, plan, task } from '../fixtures/builders.ts'
import { ruleOptions } from './pending.ts'

const opts = ruleOptions('work-item-tool-elements')
const START = '2026-12-05T06:00:00.000Z'

const rect = (id: string, version: number, x = 0): CanvasElement => ({ id, version, type: 'rectangle', x })
/** 函数而不是常量：模块未实现时不能在加载阶段抛错。 */
const canvas = (): string => serializeCanvasScene({ elements: [rect('r1', 1), rect('r2', 3)], appState: {}, files: {} })
const MD = '# 方案\n\n苹果。\n'

function doc(workItemId: string, taskId: string | null, kind: WorkItem['kind'], text: string): WorkItem {
  return {
    workItemId,
    planId: taskId === null ? null : 'P1',
    taskId,
    title: '白板',
    path: `docs/${workItemId}`,
    kind,
    text,
    revision: 1,
    createdAt: START,
    updatedAt: START,
  }
}

const TOPIC_A: ToolCaller = { role: 'topic', sessionId: 's-1', delegationDepth: 0, topicId: 'topic-a' }
const TOPIC_B: ToolCaller = { role: 'topic', sessionId: 's-2', delegationDepth: 0, topicId: 'topic-b' }

/** C1：任务 T1（Feature A → topic-a）的画布；C2：没有任务的画布；M1：任务 T1 的 markdown。 */
async function setup(): Promise<{ ports: MemoryPorts; deps: WorkItemToolDeps }> {
  const ports = createMemoryPorts(START)
  const ev = (type: NewDomainEvent['type'], payload: unknown): NewDomainEvent =>
    ({ at: START, projectId: 'proj', type, actor: 'plugin', payload }) as NewDomainEvent
  await ports.events.append([
    ev('plan.created', { plan: plan(), features: [feature('A', { topicId: 'topic-a' })], tasks: [task('T1', 'A', { status: 'done' })] }),
    ev('workitem.created', { item: doc('C1', 'T1', 'canvas', canvas()) }),
    ev('workitem.created', { item: doc('C2', null, 'canvas', canvas()) }),
    ev('workitem.created', { item: doc('M1', 'T1', 'markdown', MD) }),
  ])
  let s = 0
  const commands = createWorkItemCommands({
    projectId: 'proj',
    ports,
    newThreadId: () => 'H-new',
    newCommentId: () => 'C-new',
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

const MOVE_R1: ElementChange = { elementId: 'r1', baseVersion: 1, element: rect('r1', 1, 40) }
const DROP_R2: ElementChange = { elementId: 'r2', baseVersion: 3, element: null }

const params = (workItemId: string, changes: readonly ElementChange[], threadId: string | null = null) =>
  ({ action: 'suggest_elements', workItemId, changes, rationale: '对齐', threadId }) as const

test('suggest_elements：门禁同其他动作', opts, async () => {
  const { ports, deps } = await setup()
  const before = (await ports.events.read()).length
  const result = await handleWorkItemTool({ ...TOPIC_A, delegationDepth: 1 }, params('C1', [MOVE_R1]), deps)
  assert.deepEqual(result, { ok: false, results: [], summary: '无权调用 cowork_work_item' })
  assert.equal((await ports.events.read()).length, before)
})

test('suggest_elements：绑定 Feature 的主题提交一条按元素建议', opts, async () => {
  const { deps } = await setup()
  const result = await handleWorkItemTool(TOPIC_A, params('C1', [MOVE_R1, DROP_R2]), deps)
  assert.deepEqual(result, {
    ok: true,
    results: [{ index: 0, id: 'S1', error: null }],
    summary: '已提交按元素建议（2 处修改），等用户在画布上处理。',
  })
  const s1 = (await deps.workItems()).elementSuggestions.get('S1')
  assert.equal(s1?.author, 'topic')
  assert.equal(s1?.rationale, '对齐')
  assert.deepEqual(s1?.changes, [MOVE_R1, DROP_R2])
})

test('suggest_elements：不存在、没有权限、超量都不写事件', opts, async () => {
  const { ports, deps } = await setup()
  const before = (await ports.events.read()).length
  assert.deepEqual(await handleWorkItemTool(TOPIC_A, params('nope', [MOVE_R1]), deps), {
    ok: false,
    results: [{ index: 0, id: null, error: 'unknown_item' }],
    summary: '工作项不存在：nope',
  })
  assert.deepEqual(await handleWorkItemTool(TOPIC_B, params('C1', [MOVE_R1]), deps), {
    ok: false,
    results: [{ index: 0, id: null, error: 'not_permitted' }],
    summary: '无权修改工作项 C1',
  })
  // 没有任务、也没人投过批注的画布：谁都没有权限。
  assert.equal((await handleWorkItemTool(TOPIC_A, params('C2', [MOVE_R1]), deps)).results[0]?.error, 'not_permitted')
  const many = Array.from({ length: WORK_ITEM_ELEMENT_CHANGES_MAX + 1 }, (_, i): ElementChange => ({
    elementId: `n${i}`, baseVersion: null, element: rect(`n${i}`, 1),
  }))
  assert.deepEqual(await handleWorkItemTool(TOPIC_A, params('C1', many), deps), {
    ok: false,
    results: [{ index: 0, id: null, error: 'too_many' }],
    summary: `一次最多 ${WORK_ITEM_ELEMENT_CHANGES_MAX} 处元素修改`,
  })
  assert.equal((await ports.events.read()).length, before)
})

test('suggest_elements：命令拒绝时回错误码', opts, async () => {
  const { deps } = await setup()
  const stale: ElementChange = { elementId: 'r2', baseVersion: 1, element: null }
  assert.deepEqual(await handleWorkItemTool(TOPIC_A, params('C1', [stale]), deps), {
    ok: false,
    results: [{ index: 0, id: null, error: 'stale_element' }],
    summary: '建议被拒：stale_element',
  })
  assert.equal((await handleWorkItemTool(TOPIC_A, params('M1', [MOVE_R1]), deps)).results[0]?.error, 'wrong_kind')
  assert.equal((await handleWorkItemTool(TOPIC_A, params('C1', []), deps)).results[0]?.error, 'no_change')
  assert.equal((await handleWorkItemTool(TOPIC_A, params('C1', [MOVE_R1], 'H9'), deps)).results[0]?.error, 'unknown_thread')
})

test('suggest 对画布逐条记 wrong_kind', opts, async () => {
  const { deps } = await setup()
  const anchor = anchorFromRange(canvas(), 0, 1, 1)
  const result = await handleWorkItemTool(
    TOPIC_A,
    { action: 'suggest', workItemId: 'C1', suggestions: [{ anchor, replacement: 'x', rationale: '', threadId: null }] },
    deps,
  )
  assert.deepEqual(result.results, [{ index: 0, id: null, error: 'wrong_kind' }])
  assert.equal(result.ok, false)
})
