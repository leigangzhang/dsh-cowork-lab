/**
 * reconcile 行覆盖：只读任务回收时的 suspect 中转、已 suspect 的写任务只释放租约，
 * 以及 resend_policies 注入失败时不回滚信号。
 * 规则见 src/core/reconcile.ts 文件头第二节。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts, type MemoryPorts } from '../../src/adapters/memory/index.ts'
import type { Assignment, Plan, Task } from '../../src/protocol/index.ts'
import {
  createReconciler,
  EMPTY_PROJECTION,
  type PlanStore,
  type Reconciler,
} from '../../src/core/index.ts'
import { assignment, plan, session, task } from '../fixtures/builders.ts'

const NOW = '2026-12-05T06:00:00.000Z'

function storeFor(currentPlan: Plan, currentTask: Task, currentAssignment: Assignment): PlanStore {
  return {
    snapshot: async () => ({
      ...EMPTY_PROJECTION,
      plans: new Map([[currentPlan.planId, currentPlan]]),
      tasks: new Map([[currentTask.taskId, currentTask]]),
      assignments: new Map([[currentAssignment.assignmentId, currentAssignment]]),
    }),
    importPlan: async () => {
      throw new Error('unused')
    },
    setPlanStatus: async () => {
      throw new Error('unused')
    },
    applyPatch: async () => {
      throw new Error('unused')
    },
  }
}

function reconcilerFor(
  currentPlan: Plan,
  currentTask: Task,
  currentAssignment: Assignment,
  ports: MemoryPorts = createMemoryPorts(NOW),
): Reconciler {
  return createReconciler({
    projectId: 'proj',
    ports,
    store: storeFor(currentPlan, currentTask, currentAssignment),
    newInboxItemId: () => 'I1',
  })
}

const LOST = assignment('X1', 'T1', {
  sessionId: 'S-gone',
  state: 'running',
  reservedAt: NOW,
  dispatchedAt: NOW,
})

test('reconcile：只读写集合为空的任务回收时经 suspect 中转回 ready，不写收件箱', async () => {
  const ports = createMemoryPorts(NOW)
  const reconciler = reconcilerFor(
    plan({ status: 'active' }),
    task('T1', 'F', { status: 'running', scope: [] }),
    LOST,
    ports,
  )

  const report = await reconciler.reconcile({ dryRun: false })

  assert.deepEqual(report.findings.map((finding) => [finding.kind, finding.action]), [['lost_session', 'reclaim']])
  const events = await ports.events.read()
  assert.deepEqual(events.map((event) => event.type), [
    'watchdog.signal',
    'assignment.released',
    'task.status_changed',
    'task.status_changed',
  ])
  const transitions = events.filter((event) => event.type === 'task.status_changed')
  assert.deepEqual(
    transitions.map((event) => event.type === 'task.status_changed' && [event.payload.from, event.payload.to]),
    [['running', 'suspect'], ['suspect', 'ready']],
  )
})

test('reconcile：写任务已经是 suspect 时回收只释放租约，仍写收件箱条目', async () => {
  const ports = createMemoryPorts(NOW)
  const reconciler = reconcilerFor(
    plan({ status: 'active' }),
    task('T1', 'F', { status: 'suspect', scope: ['src/'] }),
    LOST,
    ports,
  )

  await reconciler.reconcile({ dryRun: false })

  const events = await ports.events.read()
  assert.deepEqual(events.map((event) => event.type), [
    'watchdog.signal',
    'assignment.released',
    'inbox.item_added',
  ])
  const inbox = events[2]
  assert.ok(inbox?.type === 'inbox.item_added')
  assert.equal(inbox.payload.item.kind, 'alert')
  assert.ok(inbox.payload.item.title.startsWith('T1 会话丢失：'))
})

test('reconcile：resend_policies 注入失败只吞掉异常，信号照写', async () => {
  const ports = createMemoryPorts(NOW)
  ports.sessions.sessions.set('S1', { ...session('S1', { running: true, lastEventAt: NOW }), topicId: null, inbox: [] })
  let prompts = 0
  ports.sessions.prompt = async () => {
    prompts += 1
    throw new Error('会话已断开')
  }
  const currentPlan = plan({
    status: 'active',
    policiesRev: 2,
    policies: [{ policyId: 'P-force', text: '禁止强制推送', enforcedBy: null, createdAt: NOW }],
  })
  const currentTask = task('T1', 'F', { status: 'running', contract: { policiesRev: 0 } })
  const currentAssignment = assignment('X1', 'T1', {
    sessionId: 'S1',
    state: 'dispatched',
    reservedAt: NOW,
    dispatchedAt: NOW,
  })
  const reconciler = reconcilerFor(currentPlan, currentTask, currentAssignment, ports)

  await reconciler.reconcile({ dryRun: false })

  assert.equal(prompts, 1)
  const events = await ports.events.read()
  assert.deepEqual(events.map((event) => event.type), ['watchdog.signal'])
  const signal = events[0]
  assert.ok(signal?.type === 'watchdog.signal')
  assert.equal(signal.payload.kind, 'policies_behind')
  assert.equal(signal.payload.action, 'resend_policies')
})

test('reconcile：只读任务已经是 ready、状态机不允许回 suspect 时只释放租约', async () => {
  const ports = createMemoryPorts(NOW)
  const reconciler = reconcilerFor(
    plan({ status: 'active' }),
    task('T1', 'F', { status: 'ready', scope: [] }),
    LOST,
    ports,
  )

  await reconciler.reconcile({ dryRun: false })

  const events = await ports.events.read()
  assert.deepEqual(events.map((event) => event.type), ['watchdog.signal', 'assignment.released'])
})
