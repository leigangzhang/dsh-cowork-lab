/**
 * 工作项确认（P6 补充，模块 work-item-confirm）。规则正文见 src/core/work-item.ts 文件头第五条。
 * 期望值是规则的定义，DSH 补实现时不得修改（见 AGENTS.md）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import {
  createWorkItemCommands,
  EMPTY_WORK_ITEMS,
  ProjectionError,
  projectWorkItems,
  WorkItemError,
  workItemView,
  type WorkItemErrorCode,
} from '../../src/core/index.ts'
import type { DomainEvent, WorkItem } from '../../src/protocol/index.ts'
import { ruleOptions } from './pending.ts'

const opts = ruleOptions('work-item-confirm')
const T0 = Date.parse('2026-12-05T06:00:00.000Z')
const at = (min: number): string => new Date(T0 + min * 60_000).toISOString()

const ITEM: WorkItem = {
  workItemId: 'W1',
  planId: 'P1',
  taskId: 'T1',
  title: '方案',
  path: 'docs/plan.md',
  kind: 'markdown',
  text: '# 方案\n',
  revision: 1,
  createdAt: at(0),
  updatedAt: at(0),
}

const ev = (seq: number, type: DomainEvent['type'], payload: unknown): DomainEvent =>
  ({ seq, at: at(seq), projectId: 'proj', type, actor: 'user', payload }) as DomainEvent

test('投影：确认记下版本；改版后 confirmedRevision 留在旧版本', opts, () => {
  const p = projectWorkItems(EMPTY_WORK_ITEMS, [
    ev(1, 'workitem.created', { item: ITEM }),
    ev(2, 'workitem.confirmed', { workItemId: 'W1', revision: 1 }),
  ])
  assert.equal(workItemView(p, 'W1')?.confirmedRevision, 1)
  const revised = projectWorkItems(p, [ev(3, 'workitem.revised', { workItemId: 'W1', revision: 2, text: '# 新\n', source: 'user' })])
  assert.equal(workItemView(revised, 'W1')?.confirmedRevision, 1)
  assert.equal(workItemView(revised, 'W1')?.item.revision, 2)
})

test('投影：确认不存在的工作项、或版本不是当前，抛 ProjectionError', opts, () => {
  const base = projectWorkItems(EMPTY_WORK_ITEMS, [ev(1, 'workitem.created', { item: ITEM })])
  assert.throws(() => projectWorkItems(base, [ev(2, 'workitem.confirmed', { workItemId: 'nope', revision: 1 })]), ProjectionError)
  assert.throws(() => projectWorkItems(base, [ev(2, 'workitem.confirmed', { workItemId: 'W1', revision: 2 })]), ProjectionError)
})

async function rejects(run: () => Promise<unknown>, code: WorkItemErrorCode): Promise<void> {
  await assert.rejects(run, (e: unknown) => e instanceof WorkItemError && e.code === code, code)
}

test('命令：确认当前版本写事件；拒绝条件按顺序', opts, async () => {
  const ports = createMemoryPorts(at(10))
  await ports.events.append([{ at: at(0), projectId: 'proj', type: 'workitem.created', actor: 'topic', payload: { item: ITEM } }])
  const cmd = createWorkItemCommands({
    projectId: 'proj',
    ports,
    newThreadId: () => 'TH',
    newCommentId: () => 'C',
    newSuggestionId: () => 'S',
    resolveSession: async () => null,
  })
  await rejects(() => cmd.confirm({ workItemId: 'nope', revision: 1 }), 'unknown_item')
  await rejects(() => cmd.confirm({ workItemId: 'W1', revision: 2 }), 'stale_revision')
  const head = await ports.events.head()
  await cmd.confirm({ workItemId: 'W1', revision: 1 })
  const written = await ports.events.read(head)
  assert.deepEqual(written.map((e) => [e.type, e.actor, e.at, e.payload]), [['workitem.confirmed', 'user', at(10), { workItemId: 'W1', revision: 1 }]])
  assert.equal(ports.publisher.published.length, 1)
  await rejects(() => cmd.confirm({ workItemId: 'W1', revision: 1 }), 'no_change')

  await cmd.revise({ workItemId: 'W1', baseRevision: 1, text: '# 改\n', source: 'user' })
  await cmd.confirm({ workItemId: 'W1', revision: 2 })
  const v = workItemView(projectWorkItems(EMPTY_WORK_ITEMS, await ports.events.read()), 'W1')
  assert.equal(v?.confirmedRevision, 2)
})
