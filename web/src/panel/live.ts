/**
 * ?demo=live（T-0020）：浏览器里的内存核心与本地投影。
 *
 * 核心是真的：createMemoryPorts + createPlanStore + createOrchestrator + createReconciler +
 * createInboxResolver，主题目录用 web/src/host/memory-topics.ts 的最小实现。
 *
 * 种子场景：
 * 1. 导入一份 3 Feature / 4 任务的计划并批准，runRound 派发（T1、T3、T4 各占一个主题，T2 等 T1）；
 * 2. 主题 1 上报 blocked → 收件箱「受阻」；T4 的会话用量增长后上报 done（完成时间与 token 供观测视图用）；
 * 3. 时钟 +6 分钟对账 → 对没开工的 T3 发一条状态询问（不进收件箱）；
 * 4. 再 +10 分钟对账 → T3 疑似停滞，进收件箱「疑似停滞」。
 *
 * 推送：publisher 的每条 { type: 'event' } 经 SimulatedEventStream.emit 推给面板；hello 的 seq 取
 * 种子跑完后的快照 seq（协议第 6 节：先拉快照再续传）。面板用 {@link useLivePanel} 从快照建投影，
 * 再用 projectEvents 折叠后续事件，不另写一套状态。
 */
import { useEffect, useState } from 'react'
import { createMemoryPorts } from '../../../src/adapters/memory/index.ts'
import {
  createInboxResolver,
  createOrchestrator,
  createPlanStore,
  createReconciler,
  createRunParamsCommand,
  effectiveRunParams,
  EMPTY_PROJECTION,
  handleCoworkPlan,
  projectEvents,
  type InboxResolver,
  type PlanStore,
  type Projection,
  type SetRunParamsResult,
} from '../../../src/core/index.ts'
import {
  DEFAULT_RUN_PARAMS,
  PROTOCOL_VERSION,
  type DomainEvent,
  type FeatureDraft,
  type InboxItemId,
  type IsoTime,
  type PanelSnapshot,
  type Plan,
  type PlanDraft,
  type Policy,
  type ProjectId,
  type RunParams,
  type TaskDraft,
  type ToolCaller,
} from '../../../src/protocol/index.ts'
import type { SimulatedEventStream } from '../host/host-sim.ts'
import { MemoryTopicDirectory } from '../host/memory-topics.ts'

const PROJECT_ID: ProjectId = 'proj-live'
const PLAN_ID = 'plan-live'
const MASTER: ToolCaller = { role: 'master', sessionId: 'live-master', delegationDepth: 0, topicId: null }
/** 种子的起点：对账在 09:06 和 09:16 各跑一次。 */
const START: string = '2026-12-05T09:00:00.000Z'
const BLOCKED_TASK = 'T1'
const STALE_TASK = 'T3'
const BOARD_TASK = 'T4'
const BLOCKED_BODY = '收件箱标题要不要带来源计划的名称？演示里带与不带都能过。'
/** T-0023 的种子：一条长期规则（P2 只列出来，不接宿主配置）。 */
const SEED_POLICY_TEXT = '不要改 docs/protocol.md'

function taskContract(input: {
  readonly objective: string
  readonly acceptance: readonly string[]
  readonly inScope: readonly string[]
}): TaskDraft['contract'] {
  return {
    objective: input.objective,
    acceptance: [...input.acceptance],
    inScope: [...input.inScope],
    outOfScope: [],
    inputs: [],
    outputs: [],
    estimate: { size: 'S', tokens: 30_000 },
    risk: 'low',
    affinity: { featureId: null, topicId: null },
    reviewPolicy: 'independent',
  }
}

/** 3 个 Feature、4 个任务；T1 → T2 串行让 T1 的关键路径最长，先被派发；T4 完成，供观测与甘特展示。 */
function seedDraft(): PlanDraft {
  const features: readonly FeatureDraft[] = [
    { featureId: 'F-inbox', title: '统一收件箱', dependsOn: [], ownedScope: ['web/src/panel/inbox.tsx'] },
    { featureId: 'F-live', title: '实时推送', dependsOn: [], ownedScope: ['web/src/host/host-sim.ts'] },
    { featureId: 'F-board', title: '计划视图', dependsOn: [], ownedScope: ['web/src/panel/plan-list.tsx'] },
  ]
  const tasks: readonly TaskDraft[] = [
    {
      taskId: BLOCKED_TASK,
      featureId: 'F-inbox',
      title: '收件箱统一来源',
      dependsOn: [],
      contract: taskContract({
        objective: '把主题上报、看门狗告警和计划批准收进同一个收件箱',
        acceptance: ['一行一项，原位展开一项'],
        inScope: ['web/src/panel/inbox.tsx'],
      }),
    },
    {
      taskId: 'T2',
      featureId: 'F-inbox',
      title: '收件箱截图基线',
      dependsOn: [BLOCKED_TASK],
      contract: taskContract({
        objective: '补齐统一收件箱的截图基线',
        acceptance: ['亮 / 暗 × 宽 / 窄'],
        inScope: ['e2e/inbox-unified.spec.ts'],
      }),
    },
    {
      taskId: STALE_TASK,
      featureId: 'F-live',
      title: '实时推送',
      dependsOn: [],
      contract: taskContract({
        objective: '让浏览器里的核心经模拟 SSE 推送领域事件',
        acceptance: ['收件箱由本地投影生成'],
        inScope: ['web/src/host/host-sim.ts'],
      }),
    },
    {
      taskId: BOARD_TASK,
      featureId: 'F-board',
      title: '列表视图',
      dependsOn: [],
      contract: {
        ...taskContract({
          objective: '按 Feature 分组的任务列表与运行观测条',
          acceptance: ['亮 / 暗 × 宽 / 窄'],
          inScope: ['web/src/panel/plan-list.tsx'],
        }),
        reviewPolicy: 'none',
      },
    },
  ]
  return {
    goal: 'P2 演示：统一收件箱与实时推送',
    // T-0023 的计划覆盖：并发 2（其余取项目默认）。
    runParams: { maxActiveTopics: 2 },
    features,
    tasks,
  }
}

export interface LiveSnapshot {
  readonly projection: Projection
  readonly plan: Plan | null
}

export interface LiveCore {
  /** 跑种子场景，返回开流时的快照 seq；重复调用返回同一个结果。 */
  start(): Promise<number>
  /** 当前事件日志的头；种子失败时也能开流。 */
  headSeq(): Promise<number>
  /** 视图的「现在」：核心时钟（ManualClock），不是浏览器时间，保证截图稳定。 */
  now(): IsoTime
  snapshot(): Promise<PanelSnapshot>
  resolveInbox(itemId: string, actionId: string, note: string): Promise<void>
  setRunParams(planId: string, patch: Partial<RunParams>): Promise<SetRunParamsResult>
}

/** 面板首屏快照 → 本地投影。 */
export function projectionFromSnapshot(snapshot: PanelSnapshot): Projection {
  return {
    seq: snapshot.seq,
    plans: new Map(snapshot.plans.map((plan) => [plan.planId, plan])),
    features: new Map(snapshot.features.map((feature) => [feature.featureId, feature])),
    tasks: new Map(snapshot.tasks.map((task) => [task.taskId, task])),
    assignments: new Map(snapshot.assignments.map((assignment) => [assignment.assignmentId, assignment])),
    inbox: new Map(snapshot.inbox.map((item) => [item.itemId, item])),
  }
}

/** 投影里的第一个计划（按创建时间、id 排序）；没有时为 null。 */
export function pickPlan(projection: Projection): Plan | null {
  const plans = [...projection.plans.values()].sort(
    (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt) || left.planId.localeCompare(right.planId),
  )
  return plans[0] ?? null
}

export function createLiveCore(stream: SimulatedEventStream): LiveCore {
  const ports = createMemoryPorts(START)
  const store: PlanStore = createPlanStore(PROJECT_ID, ports, { pathExists: () => true, newPlanId: () => PLAN_ID })
  const topics = new MemoryTopicDirectory()
  let assignmentSeq = 0
  let messageSeq = 0
  let inboxSeq = 0
  const newInboxItemId = (): InboxItemId => `I${++inboxSeq}`

  const orchestrator = createOrchestrator({
    projectId: PROJECT_ID,
    ports,
    store,
    topics,
    masterSessionId: MASTER.sessionId,
    params: {
      maxActiveTopics: DEFAULT_RUN_PARAMS.maxActiveTopics,
      blackoutWindows: DEFAULT_RUN_PARAMS.blackoutWindows,
      utcOffsetMinutes: DEFAULT_RUN_PARAMS.utcOffsetMinutes,
      deadlines: DEFAULT_RUN_PARAMS.deadlines,
      rotation: DEFAULT_RUN_PARAMS.rotation,
      safetyMarginTokens: 20_000,
    },
    newAssignmentId: () => `A${++assignmentSeq}`,
    newMsgId: () => `M${++messageSeq}`,
    newInboxItemId,
  })
  const reconciler = createReconciler({ projectId: PROJECT_ID, ports, store, newInboxItemId })
  const resolver: InboxResolver = createInboxResolver({ projectId: PROJECT_ID, ports, store })
  const runParams = createRunParamsCommand({ projectId: PROJECT_ID, ports, store })

  // 核心写完的每条领域事件都经模拟 SSE 推给面板；订阅放在种子之前，行为与真实 SSE 一致。
  ports.publisher.subscribe((_projectId, event) => {
    if (event.type === 'event') stream.emit(event)
  })

  const runSeed = async (): Promise<number> => {
    const imported = await handleCoworkPlan(store, MASTER, { action: 'import', draft: seedDraft(), sourceRef: 'docs/handoff/P2.md' })
    if (!imported.ok || imported.planId === null) throw new Error(`live 种子导入失败：${imported.summary}`)
    const approved = await handleCoworkPlan(store, MASTER, {
      action: 'approve',
      planId: imported.planId,
      rev: imported.rev ?? 1,
    })
    if (approved.status !== 'active') throw new Error(`live 种子批准失败：${approved.summary}`)

    const round = await orchestrator.runRound()
    const blocked = round.dispatched.find((dispatch) => dispatch.taskId === BLOCKED_TASK)
    const stale = round.dispatched.find((dispatch) => dispatch.taskId === STALE_TASK)
    const board = round.dispatched.find((dispatch) => dispatch.taskId === BOARD_TASK)
    if (blocked === undefined || stale === undefined || board === undefined) {
      throw new Error(`live 种子派发不完整：${round.dispatched.map((dispatch) => dispatch.taskId).join(',') || '无'}`)
    }

    await orchestrator.taskReport(
      { topicId: blocked.topicId, sessionId: blocked.sessionId },
      { kind: 'blocked', taskId: BLOCKED_TASK, planRev: imported.rev ?? 1, body: BLOCKED_BODY },
    )

    // T4：会话用量增长，几分钟后完成（reviewPolicy none：reported → done 并释放）——给观测视图时间和 token。
    const setSessionTokens = (sessionId: string, tokens: number): void => {
      const session = ports.sessions.sessions.get(sessionId)
      if (session === undefined) throw new Error(`live 种子会话不存在：${sessionId}`)
      ports.sessions.sessions.set(sessionId, { ...session, totalTokens: tokens })
    }
    ports.clock.advance(3 * 60)
    setSessionTokens(board.sessionId, 12_000)
    await orchestrator.taskReport(
      { topicId: board.topicId, sessionId: board.sessionId },
      { kind: 'progress', taskId: BOARD_TASK, planRev: imported.rev ?? 1, body: '列表视图骨架完成' },
    )
    ports.clock.advance(2 * 60)
    setSessionTokens(board.sessionId, 18_000)
    await orchestrator.taskReport(
      { topicId: board.topicId, sessionId: board.sessionId },
      {
        kind: 'done',
        taskId: BOARD_TASK,
        planRev: imported.rev ?? 1,
        body: '列表视图完成',
        handoff: {
          summary: '列表视图与运行观测条',
          head: 'lab-board-head',
          changedPaths: ['web/src/panel/plan-list.tsx'],
          commands: [{ command: 'npm run check', exitCode: 0 }],
          openQuestions: [],
          outputs: [],
        },
      },
    )

    // T3 的会话一直不在跑：6 分钟时 stale_dispatch 询问，16 分钟时升级为疑似停滞。
    ports.clock.advance(1 * 60)
    await reconciler.reconcile({ dryRun: false })
    ports.clock.advance(10 * 60)
    await reconciler.reconcile({ dryRun: false })

    // T-0023 的种子：一条长期规则。policy 没有对应的核心命令，直接追加后推送。
    const plan = (await store.snapshot()).plans.get(PLAN_ID)
    if (plan === undefined) throw new Error(`live 种子计划不存在：${PLAN_ID}`)
    const now = ports.clock.now()
    const policy: Policy = { policyId: 'policy-1', text: SEED_POLICY_TEXT, enforcedBy: null, createdAt: now }
    const written = await ports.events.append([{
      at: now,
      projectId: PROJECT_ID,
      type: 'plan.policy_changed',
      actor: 'master',
      payload: {
        planId: PLAN_ID,
        rev: plan.rev + 1,
        policiesRev: plan.policiesRev + 1,
        added: policy,
        removedPolicyId: null,
      },
    }])
    for (const event of written) ports.publisher.publish(PROJECT_ID, { type: 'event', event })

    return ports.events.head()
  }

  let started: Promise<number> | null = null

  return {
    start() {
      started ??= runSeed()
      return started
    },

    headSeq() {
      return ports.events.head()
    },

    now() {
      return ports.clock.now()
    },

    async snapshot() {
      const projection = await store.snapshot()
      const plan = pickPlan(projection)
      return {
        protocolVersion: PROTOCOL_VERSION,
        projectId: PROJECT_ID,
        seq: projection.seq,
        plans: [...projection.plans.values()],
        features: [...projection.features.values()],
        tasks: [...projection.tasks.values()],
        assignments: [...projection.assignments.values()],
        inbox: [...projection.inbox.values()],
        runParams: plan === null ? DEFAULT_RUN_PARAMS : effectiveRunParams(DEFAULT_RUN_PARAMS, plan).params,
      }
    },

    async resolveInbox(itemId, actionId, note) {
      await resolver.resolve({ itemId, actionId, note })
    },

    setRunParams(planId, patch) {
      return runParams.setRunParams(planId, patch)
    },
  }
}

export interface LiveProjectionState {
  readonly projection: Projection
  readonly loaded: boolean
}

const INITIAL_LIVE_STATE: LiveProjectionState = { projection: EMPTY_PROJECTION, loaded: false }

/**
 * 面板的本地投影：收到 hello 后拉一次快照，之后用 projectEvents 折叠推送来的领域事件。
 * 事件先于快照到达时进缓冲；seq 不连续或折叠失败时重拉快照（协议第 6 节的 resync 语义）。
 */
export function useLivePanel(stream: SimulatedEventStream, live: LiveCore | null): LiveProjectionState {
  const [state, setState] = useState<LiveProjectionState>(INITIAL_LIVE_STATE)

  useEffect(() => {
    if (live === null) return
    const core: LiveCore = live
    let disposed = false
    let loaded = false
    let projection = EMPTY_PROJECTION
    let pending: DomainEvent[] = []

    const publish = (): void => {
      setState({ projection, loaded })
    }

    function fold(events: readonly DomainEvent[]): void {
      let next = projection
      for (const event of [...events].sort((left, right) => left.seq - right.seq)) {
        if (event.seq <= next.seq) continue
        // 中间缺事件：本地投影已经不完整，重新拉快照，不猜。
        if (event.seq !== next.seq + 1) {
          load()
          return
        }
        try {
          next = projectEvents(next, [event])
        } catch (error) {
          console.error('live 投影折叠失败，重新拉快照', error)
          load()
          return
        }
      }
      if (next.seq === projection.seq) return
      projection = next
      publish()
    }

    function load(): void {
      loaded = false
      pending = []
      void core.snapshot().then(
        (snapshot) => {
          if (disposed) return
          projection = projectionFromSnapshot(snapshot)
          loaded = true
          publish()
          const buffered = pending
          pending = []
          fold(buffered)
        },
        (error: unknown) => {
          console.error('live 快照加载失败', error)
        },
      )
    }

    const unsubscribe = stream.subscribe((event) => {
      if (disposed) return
      if (event.type === 'hello' || event.type === 'resync') {
        load()
        return
      }
      if (event.type !== 'event') return
      if (!loaded) pending.push(event.event)
      else fold([event.event])
    })

    return () => {
      disposed = true
      unsubscribe()
    }
  }, [stream, live])

  return state
}
