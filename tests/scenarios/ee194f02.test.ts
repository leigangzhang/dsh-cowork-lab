/**
 * P1 验收场景：参考会话 ee194f02（12-04，外部规划 + 主会话自动派发）。Claude 写。
 *
 * 实况：外部计划 prompt-r2-w5.md 的 6 个阶段严格串行；只建两个执行会话（4 个 PR 约 37 万上下文），
 * 超过 60 万换续跑会话；一次 danger-full-access 审批挂起 72 分钟；执行会话按固定格式报告后停下，
 * 调度会话独立复核。这里用内存端口 + 真实核心模块把整条链路跑一遍：
 *   cowork_plan import → approve → 每阶段 runRound → 主题上报 done（带 handoff）→ 评审通过 → 下一阶段。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'
import { createOrchestrator, createPlanStore, handleCoworkPlan } from '../../src/core/index.ts'
import { DEFAULT_RUN_PARAMS, type PlanDraft, type ToolCaller } from '../../src/protocol/index.ts'
import { contract } from '../fixtures/builders.ts'
import { FakeTopicDirectory } from '../fixtures/topics.ts'
import { ruleOptions } from '../rules/pending.ts'

const MASTER: ToolCaller = { role: 'master', sessionId: 'S-master', delegationDepth: 0, topicId: null }
const STAGE_TOKENS = 185_000
const STAGES = 6

function draft(): PlanDraft {
  return {
    goal: 'R2 第五波（prompt-r2-w5.md）',
    features: [{ featureId: 'W5', title: 'R2 第五波', dependsOn: [], ownedScope: ['src/'] }],
    tasks: Array.from({ length: STAGES }, (_, i) => {
      const { policiesRev: _p, ...c } = contract({
        objective: `按 prompt-r2-w5.md 第 ${i + 1} 节执行，逐字照做`,
        acceptance: ['npm run check 全绿', 'PR 合并且 CI 通过'],
        inScope: ['src/'],
        reviewPolicy: 'independent',
      })
      return { taskId: `S${i + 1}`, featureId: 'W5', title: `阶段 ${i + 1}`, dependsOn: i === 0 ? [] : [`S${i}`], contract: c }
    }),
  }
}

test('ee194f02：6 阶段严格串行，两个执行会话，审批挂起只进收件箱，全部完成后计划 done', ruleOptions('plan-completion'), async () => {
  const ports = createMemoryPorts('2026-12-04T10:24:00.000Z')
  const store = createPlanStore('proj', ports, { pathExists: () => true, newPlanId: () => 'plan-w5' })
  const topics = new FakeTopicDirectory()
  let a = 0
  let m = 0
  let n = 0
  const orch = createOrchestrator({
    projectId: 'proj',
    ports,
    store,
    topics,
    masterSessionId: 'S-master',
    params: {
      maxActiveTopics: 3,
      blackoutWindows: [],
      utcOffsetMinutes: 480,
      deadlines: DEFAULT_RUN_PARAMS.deadlines,
      rotation: { softTokens: 600_000, hardTokens: 800_000 },
      safetyMarginTokens: 20_000,
    },
    newAssignmentId: () => `A${++a}`,
    newMsgId: () => `M${++m}`,
    newInboxItemId: () => `I${++n}`,
  })

  // 导入外部计划并批准。
  const imported = await handleCoworkPlan(store, MASTER, { action: 'import', draft: draft(), sourceRef: 'prompt-r2-w5.md' })
  assert.equal(imported.ok, true)
  assert.equal((await handleCoworkPlan(store, MASTER, { action: 'approve', planId: 'plan-w5', rev: 1 })).status, 'active')

  const routes: string[] = []
  for (let stage = 1; stage <= STAGES; stage++) {
    const taskId = `S${stage}`
    const round = await orch.runRound()
    // 严格串行：每轮只派出当前阶段，后面的阶段都在等依赖。
    assert.deepEqual(round.dispatched.map((d) => d.taskId), [taskId], `第 ${stage} 轮`)
    assert.deepEqual(round.failed, [])
    const { topicId, sessionId, route } = round.dispatched[0]!
    routes.push(route)

    // 外部计划逐字转交：投递正文带原样的目标。
    const delivered = ports.sessions.sessions.get(sessionId)!.inbox.at(-1)!.text
    assert.match(delivered, new RegExp(`按 prompt-r2-w5.md 第 ${stage} 节执行，逐字照做`))

    // 第 3 阶段：审批挂起 72 分钟。只进收件箱，不唤醒 master；用户批准后会话继续。
    if (stage === 3) {
      const blocked = await orch.taskReport({ topicId, sessionId }, { kind: 'blocked', taskId, planRev: 1, body: '等待 danger-full-access 审批' })
      assert.equal(blocked.disposition, 'inbox')
      ports.clock.advance(72 * 60)
      assert.deepEqual((await orch.runRound()).dispatched, [])
      await orch.taskReport({ topicId, sessionId }, { kind: 'progress', taskId, planRev: 1, body: '已批准，继续' })
    }

    const done = await orch.taskReport(
      { topicId, sessionId },
      {
        kind: 'done',
        taskId,
        planRev: 1,
        body: `阶段 ${stage} 完成`,
        handoff: {
          summary: `阶段 ${stage}`,
          head: `head-${stage}`,
          changedPaths: [`src/stage-${stage}.ts`],
          commands: [{ command: 'npm run check', exitCode: 0 }],
          openQuestions: [],
          outputs: [],
        },
      },
    )
    assert.equal(done.taskStatus, 'in_review')
    await orch.recordReview(taskId, 'pass', '')

    // 会话上下文随阶段增长；轮换后从新会话重新计。
    const previous = topics.runtimes.get(topicId)?.contextTokens ?? 0
    const base = route === 'reuse' ? previous : 0
    topics.runtimes.set(topicId, { topicId, running: false, pendingReview: false, contextTokens: base + STAGE_TOKENS, contextWindow: 1_000_000, inFlightPaths: [] })
    ports.clock.advance(30 * 60)
  }

  // 两个执行会话：首建 + 超过 60 万后一次轮换。
  assert.deepEqual(routes, ['create', 'reuse', 'reuse', 'reuse', 'rotate', 'reuse'])
  assert.equal(ports.sessions.sessions.size, 2)
  assert.equal(topics.topics.size, 1)

  // 全部完成：再跑一轮，没有可派的任务，计划收尾为 done。只有审批那一条进过收件箱；插件全程没唤醒 master。
  assert.equal((await orch.runRound()).dispatched.length, 0)
  const status = await handleCoworkPlan(store, MASTER, { action: 'status', planId: 'plan-w5' })
  assert.equal(status.summary, 'plan-w5 done rev1：完成 6/6，待决 1')
  assert.deepEqual(ports.sessions.masterWakes, [])
  const inbox = [...(await store.snapshot()).inbox.values()]
  assert.deepEqual(inbox.map((i) => [i.kind, i.taskId]), [['blocker', 'S3']])
})
