/**
 * planViewData 扩展（P7 设计稿对齐）：关键路径、按任务索引的待审核收件箱条目、预计完成时间。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SimulatedEventStream } from '../../web/src/host/host-sim.ts'
import { createLiveCore, pickPlan, projectionFromSnapshot } from '../../web/src/panel/live.ts'
import { planViewData } from '../../web/src/panel/plan-view-data.ts'

test('planViewData：算出非空关键路径、预计完成时间，并把未处理收件箱条目按 taskId 映射', async () => {
  const stream = new SimulatedEventStream(0)
  const live = createLiveCore(stream)
  await live.start()
  const snapshot = await live.snapshot()
  const projection = projectionFromSnapshot(snapshot)
  const plan = pickPlan(projection)
  assert.ok(plan !== null)

  const data = planViewData(projection, plan.planId, live.now())
  assert.ok(data !== null)
  assert.ok(data.criticalPath.length >= 2, `关键路径至少包含 2 个任务，实际为 ${data.criticalPath.join(' -> ')}`)
  assert.ok(data.estimatedFinishAt !== null, '有任务条时应给出预计完成时间')
  // 关键路径不包含已取消任务
  const cancelled = new Set(data.tasks.filter((t) => t.status === 'cancelled').map((t) => t.taskId))
  for (const id of data.criticalPath) {
    assert.equal(cancelled.has(id), false)
  }
  // 每个待处理且绑定 taskId 的收件箱条目都在 pendingInboxByTask 里
  for (const item of projection.inbox.values()) {
    if (item.resolvedAt !== null || item.taskId === null) continue
    assert.ok(data.pendingInboxByTask.has(item.taskId), `task ${item.taskId} 应映射到待处理收件箱条目`)
  }
})
