/**
 * ?demo=live 的补丁接线（T-0034）：演示补丁成为提案，收件箱批准 / 驳回走 plan-submit。
 * 规则见 docs/handoff/queue/T-0034-p5-live-patch.md 与 web/src/panel/live.ts 的文件头。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SimulatedEventStream } from '../../web/src/host/host-sim.ts'
import { createLiveCore, type LiveCore } from '../../web/src/panel/live.ts'

const PATCH_REASON = '收件箱截图基线拆成两步，并补一个回归任务'

async function setup(demoPatch = true): Promise<LiveCore> {
  const stream = new SimulatedEventStream(0)
  const live = createLiveCore(stream, { demoPatch })
  await live.start()
  return live
}

test('live 演示补丁：种子后有一份 open 提案和对应的 replan 收件箱条目', async () => {
  const live = await setup()
  const snapshot = await live.snapshot()
  const open = snapshot.patchProposals.filter((proposal) => proposal.status === 'open')
  assert.equal(open.length, 1)
  const proposal = open[0]
  assert.ok(proposal !== undefined)
  assert.equal(proposal.patch.reason, PATCH_REASON)
  assert.deepEqual(proposal.tasks.map((task) => task.taskId), ['T2a', 'T2b', 'T5'])
  assert.deepEqual(proposal.cancelledTaskIds, ['T2'])

  const item = snapshot.inbox.find((candidate) => candidate.itemId === proposal.inboxItemId)
  assert.equal(item?.kind, 'replan')
  assert.deepEqual(item?.actions.map((action) => action.actionId), ['apply_patch', 'reject_patch'])
})

test('live 演示补丁：不带 patch=1 时没有提案', async () => {
  const live = await setup(false)
  const snapshot = await live.snapshot()
  assert.deepEqual(snapshot.patchProposals, [])
  assert.equal(snapshot.inbox.some((item) => item.kind === 'replan'), false)
})

test('live 演示补丁：批准后 T2 取消、新任务进计划、提案 applied', async () => {
  const live = await setup()
  const before = await live.snapshot()
  const proposal = before.patchProposals.find((candidate) => candidate.status === 'open')
  assert.ok(proposal !== undefined)

  await live.resolveInbox(proposal.inboxItemId, 'apply_patch', '')

  const after = await live.snapshot()
  assert.equal(after.tasks.find((task) => task.taskId === 'T2')?.status, 'cancelled')
  for (const taskId of ['T2a', 'T2b', 'T5']) {
    assert.equal(after.tasks.find((task) => task.taskId === taskId)?.status, 'pending')
  }
  assert.equal(
    after.patchProposals.find((candidate) => candidate.proposalId === proposal.proposalId)?.status,
    'applied',
  )
  assert.notEqual(
    after.inbox.find((item) => item.itemId === proposal.inboxItemId)?.resolvedAt,
    null,
  )
})

test('live 演示补丁：驳回后计划不变、新任务不出现、提案 rejected', async () => {
  const live = await setup()
  const before = await live.snapshot()
  const proposal = before.patchProposals.find((candidate) => candidate.status === 'open')
  assert.ok(proposal !== undefined)

  await live.resolveInbox(proposal.inboxItemId, 'reject_patch', '先不做')

  const after = await live.snapshot()
  assert.equal(after.tasks.find((task) => task.taskId === 'T2')?.status, 'pending')
  for (const taskId of ['T2a', 'T2b', 'T5']) {
    assert.equal(after.tasks.some((task) => task.taskId === taskId), false)
  }
  assert.equal(
    after.patchProposals.find((candidate) => candidate.proposalId === proposal.proposalId)?.status,
    'rejected',
  )
  assert.equal(
    after.inbox.find((item) => item.itemId === proposal.inboxItemId)?.resolvedAt !== null,
    true,
  )
})
