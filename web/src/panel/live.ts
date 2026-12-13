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
 * 4. 再 +10 分钟对账 → T3 疑似停滞，进收件箱「疑似停滞」；
 * 5. T-0039：T3 产出一份图表工作项 W2（7 节点流程图 + 一条会把源码改坏的文字建议；
 *    `?demo=live&diagramError=1` 时 W2 直接是错误源码，用于没有旧预览的错误态）。
 * 6. T-0040：T2 产出一份画布工作项 W3（9 个元素，一条按元素建议 + 一条元素批注；
 *    `?demo=live&canvasThumbnail=1` 停在缩略图态，供截图基线使用）。
 *
 * 推送：publisher 的每条 { type: 'event' } 经 SimulatedEventStream.emit 推给面板；hello 的 seq 取
 * 种子跑完后的快照 seq（协议第 6 节：先拉快照再续传）。面板用 {@link useLivePanel} 从快照建投影，
 * 再用 projectEvents 折叠后续事件，不另写一套状态。
 */
import { useEffect, useState } from 'react'
import { createMemoryPorts, MemoryMergeHost } from '../../../src/adapters/memory/index.ts'
import {
  activityEntries,
  anchorFromRange,
  createInboxResolver,
  createMemoryCommands,
  createMergeFlow,
  createInterjections,
  createDecisions,
  projectDecisions,
  projectMemoryView,
  runParamChanges,
  type RunParamChange,
  projectRunParamsDefaults,
  notificationsView,
  createSessionInspector,
  localDate,
  InterjectionError,
  createOrchestrator,
  createPatchCommands,
  createPlanStore,
  createReconciler,
  createRunParamsCommand,
  createStudioCommands,
  createWorkItemCommands,
  effectiveRunParams,
  EMPTY_PROJECTION,
  EMPTY_STUDIO_ASSETS,
  EMPTY_WORK_ITEMS,
  handleCoworkPlan,
  patchNotices,
  planTimeline,
  projectEvents,
  projectReviews,
  projectStudioAssets,
  projectWorkItems,
  runtimeView,
  serializeCanvasScene,
  studioEntries,
  workItemView,
  type InboxResolver,
  type MemoryCommands,
  type PatchCommands,
  type PlanStore,
  type Projection,
  type SetRunParamsResult,
  type StudioCommands,
  type StudioAssetProjection,
  type SubmitPatchResult,
  type WorkItemCommands,
  type WorkItemProjection,
} from '../../../src/core/index.ts'
import {
  DEFAULT_RUN_PARAMS,
  PROTOCOL_VERSION,
  type DomainEvent,
  type ElementSuggestion,
  type FeatureDraft,
  type InboxItemId,
  type IsoTime,
  type NotificationsView,
  type PanelSnapshot,
  type Plan,
  type PlanDraft,
  type PlanPatch,
  type PlanTimeline,
  type Policy,
  type ProjectId,
  type ProjectMemoryView,
  type RunParams,
  type RuntimeView,
  type SessionId,
  type StudioEntry,
  type Suggestion,
  type Task,
  type TaskDraft,
  type TaskId,
  type ToolCaller,
  type WorkItem,
  type WorkItemId,
  type WorkItemView,
  type AnnotationThread,
  type CanvasElement,
} from '../../../src/protocol/index.ts'
import type { ActivityEntry, DecisionRecord } from '../../../src/protocol/index.ts'
import type { SimulatedEventStream } from '../host/host-sim.ts'
import { MemoryTopicDirectory } from '../host/memory-topics.ts'
import { SEED_DECISIONS } from './live-decisions.ts'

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

/** T-0030 的种子：T4 产出的工作项。 */
const BOARD_WORK_ITEM: WorkItemId = 'W1'
const BOARD_DOC_PATH = 'docs/p2-board.md'
const ANNOTATED_SENTENCE = '让用户一眼看清哪些任务在跑、哪些在等依赖'
const INDEPENDENT_SENTENCE = '默认展示当前计划，不额外选择'
const BOARD_DOC = [
  '# 列表视图设计方案',
  '',
  '列表视图把 Feature 分组，按任务号排序，让用户一眼看清哪些任务在跑、哪些在等依赖。',
  '',
  '## 目标',
  '',
  '- 默认展示当前计划，不额外选择',
  '- 完成数、活跃时间与 token 都从投影计算',
  '- 窄面板只留任务号、标题、状态与活跃耗时',
  '',
  '## 数据来源',
  '',
  '面板只认本地投影，不另造一份演示数据：',
  '',
  '```ts',
  'const projection = await store.snapshot()',
  'const view = planViewData(projection, planId, now)',
  '```',
  '',
  '## 列与口径',
  '',
  '| 列 | 来源 | 说明 |',
  '| --- | --- | --- |',
  '| 状态 | task.status | 与 Chip 色调一致 |',
  '| 会话 | assignment.sessionId | 已释放的取最近一条 |',
  '| 活跃 | observePlan | 扣除宿主睡眠 |',
  '| token | assignment.tokensAtEnd | 本任务用量 |',
  '',
  '## 交互',
  '',
  '1. 点击「列表」标签进入列表视图',
  '2. 有工作项的任务行显示「打开文档」',
  '3. 点击后在右侧栏打开独立标签',
  '',
  '## 待确认',
  '',
  '收件箱标题要不要带来源计划的名称？演示里带与不带都能过。',
  '',
  '> 先按不带名称实现，等真宿主接入后再定。',
  '',
].join('\n')

/** T-0039 的种子：T3 产出的图表工作项（7 节点、2 分组、带文字的连线）。 */
const DIAGRAM_WORK_ITEM: WorkItemId = 'W2'
const DIAGRAM_DOC_PATH = 'docs/p6-runtime-flow.mmd'
const DIAGRAM_SUGGESTED_QUOTE = 'D[追加事件]'
const DIAGRAM_TEXT = [
  'flowchart TD',
  '  subgraph 宿主',
  '    A[用户操作] --> B[面板命令]',
  '  end',
  '  subgraph 核心',
  '    B --> C{校验}',
  '    C -->|通过| D[追加事件]',
  '    C -->|拒绝| E[错误提示]',
  '    D --> F[投影折叠]',
  '  end',
  '  F -->|SSE| G[面板刷新]',
  '  E --> A',
  '  G --> A',
].join('\n')
/** 接受下面那条建议后源码缺右括号；?demo=live&diagramError=1 直接用它做错误态。 */
const DIAGRAM_BROKEN_TEXT = DIAGRAM_TEXT.replace(DIAGRAM_SUGGESTED_QUOTE, 'D[追加事件')

/** 原型演示开关；Node 里跑 live 种子时没有 window，一律 false。 */
function demoFlag(name: string): boolean {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get(name) === '1'
}

function canvasSeed(id: string): number {
  let hash = 0
  for (let index = 0; index < id.length; index++) hash = (Math.imul(hash, 31) + id.charCodeAt(index)) >>> 0
  return hash
}

function canvasBase(
  id: string,
  type: string,
  x: number,
  y: number,
  width: number,
  height: number,
): CanvasElement {
  const seed = canvasSeed(id)
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: '#1f2329',
    backgroundColor: '#eef1f5',
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 3 },
    seed,
    version: 1,
    versionNonce: seed,
    isDeleted: false,
    boundElements: [],
    updated: 1,
    link: null,
    locked: false,
  }
}

function canvasRect(id: string, x: number, y: number, width: number, height: number): CanvasElement {
  return canvasBase(id, 'rectangle', x, y, width, height)
}

function canvasText(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
): CanvasElement {
  return {
    ...canvasBase(id, 'text', x, y, width, height),
    backgroundColor: 'transparent',
    roundness: null,
    text,
    originalText: text,
    fontSize: 18,
    fontFamily: 2,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    lineHeight: 1.25,
  }
}

function canvasArrow(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  points: readonly (readonly number[])[],
): CanvasElement {
  return {
    ...canvasBase(id, 'arrow', x, y, width, height),
    backgroundColor: 'transparent',
    roundness: { type: 2 },
    points,
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: 'arrow',
  }
}

/** T-0040 的种子：T2 产出的画布工作项（9 个元素，含文字、两个箭头）。 */
const CANVAS_WORK_ITEM: WorkItemId = 'W3'
const CANVAS_DOC_PATH = 'docs/p6-inbox-sketch.excalidraw'
const CANVAS_BOX_A = canvasRect('box-a', 40, 80, 160, 80)
const CANVAS_TEXT_A = canvasText('text-a', 60, 105, 120, 30, '主题上报')
const CANVAS_BOX_B = canvasRect('box-b', 280, 80, 160, 80)
const CANVAS_TEXT_B = canvasText('text-b', 300, 105, 120, 30, '统一收件箱')
const CANVAS_BOX_C = canvasRect('box-c', 520, 80, 160, 80)
const CANVAS_TEXT_C = canvasText('text-c', 540, 105, 120, 30, '用户处置')
const CANVAS_TEXT = serializeCanvasScene({
  elements: [
    canvasText('title', 40, 20, 200, 30, '收件箱流程'),
    CANVAS_BOX_A,
    CANVAS_TEXT_A,
    CANVAS_BOX_B,
    CANVAS_TEXT_B,
    CANVAS_BOX_C,
    CANVAS_TEXT_C,
    canvasArrow('arrow-1', 200, 120, 80, 0, [[0, 0], [80, 0]]),
    canvasArrow('arrow-2', 440, 120, 80, 0, [[0, 0], [80, 0]]),
  ],
  appState: {},
  files: {},
})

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

/** T-0034 的演示补丁：T2 拆成亮 / 暗两步，并补一条回归任务；manual 计划会把它变成待批准提案。 */
function seedPatch(baseRev: number): PlanPatch {
  const inScope = ['e2e/inbox-unified.spec.ts']
  return {
    planId: PLAN_ID,
    baseRev,
    reason: '收件箱截图基线拆成两步，并补一个回归任务',
    ops: [
      {
        op: 'split',
        taskId: 'T2',
        into: [
          {
            taskId: 'T2a',
            featureId: 'F-inbox',
            title: '收件箱亮色基线',
            dependsOn: [BLOCKED_TASK],
            contract: taskContract({
              objective: '补齐统一收件箱的亮色截图基线',
              acceptance: ['亮色宽 / 窄'],
              inScope,
            }),
          },
          {
            taskId: 'T2b',
            featureId: 'F-inbox',
            title: '收件箱暗色基线',
            dependsOn: ['T2a'],
            contract: taskContract({
              objective: '补齐统一收件箱的暗色截图基线',
              acceptance: ['暗色宽 / 窄'],
              inScope,
            }),
          },
        ],
      },
      {
        op: 'add',
        tasks: [
          {
            taskId: 'T5',
            featureId: 'F-inbox',
            title: '收件箱回归',
            dependsOn: ['T2b'],
            contract: taskContract({
              objective: '补一条统一收件箱的回归用例',
              acceptance: ['拆成两步后收件箱仍可用'],
              inScope,
            }),
          },
        ],
      },
    ],
  }
}

export interface LiveSnapshot {
  readonly projection: Projection
  readonly plan: Plan | null
}

/** 工作室一次读取的快照：资料投影、条目，以及工作项缩略图要用的视图。 */
export interface LiveStudioSnapshot {
  readonly assets: StudioAssetProjection
  readonly entries: readonly StudioEntry[]
  readonly views: readonly WorkItemView[]
}

export interface LiveCore {
  /** 跑种子场景，返回开流时的快照 seq；重复调用返回同一个结果。 */
  start(): Promise<number>
  /** 当前事件日志的头；种子失败时也能开流。 */
  headSeq(): Promise<number>
  /** 视图的「现在」：核心时钟（ManualClock），不是浏览器时间，保证截图稳定；种子跑完后随心跳前进（P7）。 */
  now(): IsoTime
  snapshot(): Promise<PanelSnapshot>
  /** P8（1.7.0）：主题与会话运行态（GET /runtime 原型）。 */
  runtime(): Promise<RuntimeView>
  /** P8（1.8.0）：收件箱「通知」标签的数据（GET /notifications 原型）。 */
  notifications(): Promise<NotificationsView>
  /** P8：计划时间线（GET /plans/:planId/timeline 原型），甘特用它叠加阻塞 / 等审批 / 空闲区间。 */
  planTimeline(planId: string): Promise<PlanTimeline>
  resolveInbox(itemId: string, actionId: string, note: string): Promise<void>
  /** 提交补丁（actor planner）：直接应用或变成待批准提案。 */
  submitPatch(patch: PlanPatch): Promise<SubmitPatchResult>
  setRunParams(planId: string, patch: Partial<RunParams>): Promise<SetRunParamsResult>
  /** P7：项目级运行参数默认（POST /run-params/defaults 的原型）。 */
  setProjectRunParams(patch: Partial<RunParams>): Promise<SetRunParamsResult>
  /** 工作项的七条命令：加批注、回复、解决、让主题修改、提建议、处理建议、改版。 */
  readonly workItems: WorkItemCommands
  /** 工作室的资料增删命令（P6 补充）。 */
  readonly studioCommands: StudioCommands
  /** 一个工作项的完整视图（从事件日志折叠）；不存在为 null。 */
  workItem(workItemId: WorkItemId): Promise<WorkItemView | null>
  /** 任务 → 工作项；计划列表用它判断哪些任务有文档。 */
  workItemsForTask(taskId: TaskId): Promise<readonly WorkItem[]>
  /** 全部工作项视图（Artifact 工作室用），按更新时间倒序。 */
  workItemViews(): Promise<readonly WorkItemView[]>
  /** 工作室条目与资料投影（左侧主区 Cowork 用）。 */
  studioSnapshot(): Promise<LiveStudioSnapshot>
  /** 活动流（T-0046，GET /activity 的原型）：全部事件 → activityEntries，新的在前。 */
  activity(): Promise<readonly ActivityEntry[]>
  /** 决策记录（P7 第 8 项），按 updatedAt 倒序；项目记忆标签用。 */
  decisions(): Promise<readonly DecisionRecord[]>
  /** P7（1.6.0）：运行参数变更记录（新的在前），项目记忆里列出。 */
  runParamChanges(): Promise<readonly RunParamChange[]>
  /** P8（1.7.0）：项目记忆（GET /memory 原型）：规则来源与送达、约定与所有权、计划摘要。 */
  memory(): Promise<ProjectMemoryView>
  /** P8（1.7.0）：「新增规则」等命令（POST /memory/... 原型）。 */
  readonly memoryCommands: MemoryCommands
  /** 撤回一条插话（P7，POST /interjections/:id/revoke 的原型）；不能撤回时返回原因文本，成功为 null。 */
  revokeInterjection(interjectionId: string): Promise<string | null>
  /** 每个任务收到的 assignment.progress 上报次数（主题页底部「进度 · 上报 N 次，已静默更新」）。 */
  progressCounts?(): Promise<ReadonlyMap<TaskId, number>>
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
    proposals: new Map(snapshot.patchProposals.map((proposal) => [proposal.proposalId, proposal])),
    suspensions: snapshot.suspensions,
    projectRunParams: snapshot.projectRunParams,
  }
}

/** 投影里的第一个计划（按创建时间、id 排序）；没有时为 null。 */
export function pickPlan(projection: Projection): Plan | null {
  const plans = [...projection.plans.values()].sort(
    (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt) || left.planId.localeCompare(right.planId),
  )
  return plans[0] ?? null
}

export function createLiveCore(
  stream: SimulatedEventStream,
  options: { readonly demoPatch?: boolean; readonly diagramError?: boolean; readonly studio?: boolean } = {},
): LiveCore {
  const diagramError = options.diagramError ?? demoFlag('diagramError')
  // P7：?merge=1 时评审通过后停在 merge_ready，由模拟的合并锁与 git 合并（T1 走完整条合并流程）。
  const mergeDemo = demoFlag('merge')
  // P7：?interject=1 时种子末尾插两句话（一条规则、一条新需求），活动流里可以撤回。
  const interjectDemo = demoFlag('interject')
  // P7：?decisions=1 时种子末尾写三条决策记录（已落地 / 已驳回 / 提案），工作室「决策记录」类别有条目。
  const decisionsDemo = demoFlag('decisions')
  // P7：?inspect=1 时种子末尾给一个在跑的主题会话记两次工具调用（sleep 轮询、自行合并），跑一次会话巡检。
  const inspectDemo = demoFlag('inspect')
  // P7：?runparams=1 时种子末尾按运行参数设计稿写项目默认、本计划覆盖主题会话模型，并加一条锁定子代理模型的规则 r2。
  const runParamsDemo = demoFlag('runparams')
  const ports = createMemoryPorts(START)
  const store: PlanStore = createPlanStore(PROJECT_ID, ports, { pathExists: () => true, newPlanId: () => PLAN_ID })
  const topics = new MemoryTopicDirectory()
  let assignmentSeq = 0
  let messageSeq = 0
  let inboxSeq = 0
  let proposalSeq = 0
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
    deferMerge: mergeDemo,
  })
  const mergeFlow = createMergeFlow({ projectId: PROJECT_ID, ports, store, mergeHost: new MemoryMergeHost(), newInboxItemId })
  let interjectionSeq = 0
  let interjectionPolicySeq = 0
  const interjections = createInterjections({
    projectId: PROJECT_ID,
    ports,
    store,
    newInterjectionId: () => `J${++interjectionSeq}`,
    newPolicyId: () => `PJ${++interjectionPolicySeq}`,
  })
  let decisionSeq = 0
  const decisions = createDecisions({
    projectId: PROJECT_ID,
    ports,
    store,
    newDecisionId: () => `D${++decisionSeq}`,
    newWorkItemId: () => `DW${decisionSeq}`,
    utcOffsetMinutes: DEFAULT_RUN_PARAMS.utcOffsetMinutes,
  })
  const reconciler = createReconciler({ projectId: PROJECT_ID, ports, store, newInboxItemId })
  const resolver: InboxResolver = createInboxResolver({ projectId: PROJECT_ID, ports, store })
  const patches: PatchCommands = createPatchCommands({
    projectId: PROJECT_ID,
    ports,
    pathExists: () => true,
    newProposalId: () => `PP${++proposalSeq}`,
    newInboxItemId,
  })
  const runParams = createRunParamsCommand({ projectId: PROJECT_ID, ports, store })
  let policySeq = 0
  let conventionSeq = 0
  const memoryCommands = createMemoryCommands({
    projectId: PROJECT_ID,
    ports,
    store,
    newPolicyId: () => `P${++policySeq}`,
    newConventionId: () => `CV${++conventionSeq}`,
  })

  /** 补丁应用后给被取消任务的主题会话 steer 一句；投递失败吞掉，不回滚补丁。 */
  const notifyCancelled = async (patch: PlanPatch, toRev: number, sinceSeq: number): Promise<void> => {
    const events = await ports.events.read(sinceSeq)
    const releaseIds: string[] = []
    for (const event of events) {
      if (event.type === 'assignment.released' && event.payload.reason === 'cancelled') {
        releaseIds.push(event.payload.assignmentId)
      }
    }
    if (releaseIds.length === 0) return
    const projection = await store.snapshot()
    const notices = patchNotices(
      patch,
      toRev,
      { releases: releaseIds.map((assignmentId) => ({ assignmentId, reason: 'cancelled' as const })) },
      [...projection.assignments.values()],
    )
    for (const notice of notices) {
      try {
        await ports.sessions.prompt({ sessionId: notice.sessionId, text: notice.text, mode: notice.mode })
      } catch {
        // 会话可能已关闭；通知失败不回滚补丁。
      }
    }
  }

  /**
   * 补丁提案的批准 / 驳回走 plan-submit，不走通用收件箱处置器。
   * 返回 true 表示动作已在这里处理完；其余情况仍交给 resolver。
   */
  const resolvePatchInbox = async (itemId: string, actionId: string, note: string): Promise<boolean> => {
    const projection = await store.snapshot()
    const item = projection.inbox.get(itemId)
    if (item?.kind !== 'replan') return false
    const proposal = [...projection.proposals.values()].find(
      (candidate) => candidate.inboxItemId === itemId,
    )
    if (proposal === undefined) return false
    const sinceSeq = await ports.events.head()
    const resolved = await patches.resolveProposal(
      proposal.proposalId,
      actionId === 'apply_patch' ? 'apply' : 'reject',
      note,
    )
    if (resolved.status === 'applied' && resolved.rev !== null) {
      await notifyCancelled(proposal.patch, resolved.rev, sinceSeq)
    }
    return true
  }

  let threadSeq = 0
  let commentSeq = 0
  let suggestionSeq = 0
  let assetSeq = 0
  const readWorkItems = async (): Promise<WorkItemProjection> => projectWorkItems(
    EMPTY_WORK_ITEMS,
    await ports.events.read(),
  )

  /** 工作项的产出任务当前 / 最近一条 assignment 的会话。 */
  const resolveSession = async (item: WorkItem): Promise<SessionId | null> => {
    const projection = await store.snapshot()
    const candidates = [...projection.assignments.values()].filter(
      (assignment) => assignment.taskId === item.taskId && assignment.sessionId !== null,
    )
    const live = candidates.filter((assignment) => assignment.state !== 'released')
    const pool = live.length > 0 ? live : candidates
    pool.sort((left, right) => {
      const leftAt = Date.parse(left.dispatchedAt ?? left.reservedAt)
      const rightAt = Date.parse(right.dispatchedAt ?? right.reservedAt)
      return leftAt - rightAt || left.assignmentId.localeCompare(right.assignmentId)
    })
    return pool.at(-1)?.sessionId ?? null
  }

  const workItems = createWorkItemCommands({
    projectId: PROJECT_ID,
    ports,
    newThreadId: () => `TH${++threadSeq}`,
    newCommentId: () => `C${++commentSeq}`,
    newSuggestionId: () => `SG${++suggestionSeq}`,
    resolveSession,
  })
  const studioCommands = createStudioCommands({
    projectId: PROJECT_ID,
    ports,
    newAssetId: () => `SA${++assetSeq}`,
  })

  // 核心写完的每条领域事件都经模拟 SSE 推给面板；订阅放在种子之前，行为与真实 SSE 一致。
  ports.publisher.subscribe((_projectId, event) => {
    if (event.type === 'event') stream.emit(event)
  })

  /** runSeed 各阶段共享的派发结果（RoundReport.dispatched 的条目）。 */
  type SeedDispatch = { readonly taskId: string; readonly topicId: string; readonly sessionId: string }

  const seedPlanImport = async (): Promise<number> => {
    const imported = await handleCoworkPlan(store, MASTER, { action: 'import', draft: seedDraft(), sourceRef: 'docs/handoff/P2.md' })
    if (!imported.ok || imported.planId === null) throw new Error(`live 种子导入失败：${imported.summary}`)
    const approved = await handleCoworkPlan(store, MASTER, {
      action: 'approve',
      planId: imported.planId,
      rev: imported.rev ?? 1,
    })
    if (approved.status !== 'active') throw new Error(`live 种子批准失败：${approved.summary}`)
    return imported.rev ?? 1
  }

  const seedInitialRound = async (): Promise<{ blocked: SeedDispatch; board: SeedDispatch }> => {
    const round = await orchestrator.runRound()
    const blocked = round.dispatched.find((dispatch) => dispatch.taskId === BLOCKED_TASK)
    const stale = round.dispatched.find((dispatch) => dispatch.taskId === STALE_TASK)
    const board = round.dispatched.find((dispatch) => dispatch.taskId === BOARD_TASK)
    if (blocked === undefined || stale === undefined || board === undefined) {
      throw new Error(`live 种子派发不完整：${round.dispatched.map((dispatch) => dispatch.taskId).join(',') || '无'}`)
    }
    return { blocked, board }
  }

  const seedBlockedReport = async (blocked: SeedDispatch, planRev: number): Promise<void> => {
    await orchestrator.taskReport(
      { topicId: blocked.topicId, sessionId: blocked.sessionId },
      { kind: 'blocked', taskId: BLOCKED_TASK, planRev, body: BLOCKED_BODY },
    )
  }

  const seedBoardProgress = async (board: SeedDispatch, planRev: number): Promise<void> => {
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
      { kind: 'progress', taskId: BOARD_TASK, planRev, body: '列表视图骨架完成' },
    )
    ports.clock.advance(2 * 60)
    setSessionTokens(board.sessionId, 18_000)
    await orchestrator.taskReport(
      { topicId: board.topicId, sessionId: board.sessionId },
      {
        kind: 'done',
        taskId: BOARD_TASK,
        planRev,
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
  }

  const seedReconcile = async (): Promise<void> => {
    // T3 的会话一直不在跑：6 分钟时 stale_dispatch 询问，16 分钟时升级为疑似停滞。
    ports.clock.advance(1 * 60)
    await reconciler.reconcile({ dryRun: false })
    ports.clock.advance(10 * 60)
    await reconciler.reconcile({ dryRun: false })
  }

  const seedPlanPolicy = async (): Promise<void> => {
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
  }

  const seedDocWorkItem = async (itemNow: IsoTime): Promise<void> => {
    // T-0030 的种子：T4 产出一份工作项，并把它挂到任务的 workItemId 上。
    // 没有「改任务」的核心命令，关联走 plan.patched 的 tasks 快照（投影按 id 覆盖）。
    const boardTask = (await store.snapshot()).tasks.get(BOARD_TASK)
    if (boardTask === undefined) throw new Error(`live 种子任务不存在：${BOARD_TASK}`)
    const workItem: WorkItem = {
      workItemId: BOARD_WORK_ITEM,
      planId: PLAN_ID,
      taskId: BOARD_TASK,
      title: boardTask.title,
      path: BOARD_DOC_PATH,
      kind: 'markdown',
      text: BOARD_DOC,
      revision: 1,
      createdAt: itemNow,
      updatedAt: itemNow,
    }
    const itemEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'workitem.created',
      actor: 'topic',
      payload: { item: workItem },
    }])
    for (const event of itemEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })

    const linkPlan = (await store.snapshot()).plans.get(PLAN_ID)
    if (linkPlan === undefined) throw new Error(`live 种子计划不存在：${PLAN_ID}`)
    const linkedTask: Task = { ...boardTask, workItemId: workItem.workItemId, planRev: linkPlan.rev + 1 }
    const linkEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'plan.patched',
      actor: 'topic',
      payload: {
        planId: PLAN_ID,
        fromRev: linkPlan.rev,
        toRev: linkPlan.rev + 1,
        patch: {
          planId: PLAN_ID,
          baseRev: linkPlan.rev,
          reason: `关联工作项 ${workItem.workItemId}`,
          ops: [],
        },
        features: [],
        tasks: [linkedTask],
      },
    }])
    for (const event of linkEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const seedDiagramWorkItem = async (itemNow: IsoTime): Promise<void> => {
    // T-0039 的种子：T3 产出一份图表工作项，并挂到任务的 workItemId 上。
    const diagramTask = (await store.snapshot()).tasks.get(STALE_TASK)
    if (diagramTask === undefined) throw new Error(`live 种子任务不存在：${STALE_TASK}`)
    const diagramItem: WorkItem = {
      workItemId: DIAGRAM_WORK_ITEM,
      planId: PLAN_ID,
      taskId: STALE_TASK,
      title: '实时推送流程',
      path: DIAGRAM_DOC_PATH,
      kind: 'diagram',
      text: diagramError ? DIAGRAM_BROKEN_TEXT : DIAGRAM_TEXT,
      revision: 1,
      createdAt: itemNow,
      updatedAt: itemNow,
    }
    const diagramEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'workitem.created',
      actor: 'topic',
      payload: { item: diagramItem },
    }])
    for (const event of diagramEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })

    const diagramPlan = (await store.snapshot()).plans.get(PLAN_ID)
    if (diagramPlan === undefined) throw new Error(`live 种子计划不存在：${PLAN_ID}`)
    const linkedDiagramTask: Task = {
      ...diagramTask,
      workItemId: diagramItem.workItemId,
      planRev: diagramPlan.rev + 1,
    }
    const diagramLinkEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'plan.patched',
      actor: 'topic',
      payload: {
        planId: PLAN_ID,
        fromRev: diagramPlan.rev,
        toRev: diagramPlan.rev + 1,
        patch: {
          planId: PLAN_ID,
          baseRev: diagramPlan.rev,
          reason: `关联工作项 ${diagramItem.workItemId}`,
          ops: [],
        },
        features: [],
        tasks: [linkedDiagramTask],
      },
    }])
    for (const event of diagramLinkEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const seedDocAnnotations = async (): Promise<void> => {
    // 一条用户批注 + 主题回复 + 主题建议（回应批注）；第二处是主题主动建议。
    const annotatedAt = BOARD_DOC.indexOf(ANNOTATED_SENTENCE)
    const independentAt = BOARD_DOC.indexOf(INDEPENDENT_SENTENCE)
    if (annotatedAt < 0 || independentAt < 0) throw new Error('live 工作项种子句子不在正文里')
    const annotatedAnchor = (): ReturnType<typeof anchorFromRange> => anchorFromRange(
      BOARD_DOC,
      annotatedAt,
      annotatedAt + ANNOTATED_SENTENCE.length,
      1,
    )
    const { threadId } = await workItems.addAnnotation({
      workItemId: BOARD_WORK_ITEM,
      anchor: annotatedAnchor(),
      body: '这句话有点长，拆开更好读。',
      author: 'user',
    })
    await workItems.reply({
      threadId,
      body: '好，我提一个短一点的版本。',
      author: 'topic',
    })
    await workItems.propose({
      workItemId: BOARD_WORK_ITEM,
      anchor: annotatedAnchor(),
      replacement: '让用户一眼看清任务在跑还是在等依赖',
      author: 'topic',
      threadId,
      rationale: '回应批注：缩短句子。',
    })
    await workItems.propose({
      workItemId: BOARD_WORK_ITEM,
      anchor: anchorFromRange(BOARD_DOC, independentAt, independentAt + INDEPENDENT_SENTENCE.length, 1),
      replacement: '默认展示当前计划，不额外选择视图',
      author: 'topic',
      threadId: null,
      rationale: '把「选择视图」说清楚，避免和切换计划混淆。',
    })
  }

  const seedDiagramSuggestion = async (itemNow: IsoTime): Promise<void> => {
    // 图表上的一条文字建议：接受后源码缺右括号，用来演示错误条与旧预览保留。
    // diagramError=1 直接给错误源码（没有上一次成功的预览）。
    // 固定 suggestionId，不占 newSuggestionId 的序号（W1 的运行时建议从 SG3 开始）。
    if (!diagramError) {
      const suggestedAt = DIAGRAM_TEXT.indexOf(DIAGRAM_SUGGESTED_QUOTE)
      if (suggestedAt < 0) throw new Error('live 图表种子句子不在正文里')
      const diagramSuggestion: Suggestion = {
        suggestionId: 'SG-diagram-demo',
        workItemId: DIAGRAM_WORK_ITEM,
        threadId: null,
        anchor: anchorFromRange(
          DIAGRAM_TEXT,
          suggestedAt,
          suggestedAt + DIAGRAM_SUGGESTED_QUOTE.length,
          1,
        ),
        replacement: 'D[追加事件',
        author: 'topic',
        rationale: '把节点文字收短一点（演示：接受后源码缺右括号）。',
        status: 'open',
        createdAt: itemNow,
        resolvedAt: null,
      }
      const suggestionEvents = await ports.events.append([{
        at: itemNow,
        projectId: PROJECT_ID,
        type: 'suggestion.proposed',
        actor: 'topic',
        payload: { suggestion: diagramSuggestion },
      }])
      for (const event of suggestionEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
    }
  }

  const seedCanvasWorkItem = async (itemNow: IsoTime): Promise<void> => {
    // T-0040 的种子：T2 产出一份画布工作项，并挂到任务的 workItemId 上。
    const canvasTask = (await store.snapshot()).tasks.get('T2')
    if (canvasTask === undefined) throw new Error('live 种子任务不存在：T2')
    const canvasItem: WorkItem = {
      workItemId: CANVAS_WORK_ITEM,
      planId: PLAN_ID,
      taskId: 'T2',
      title: '收件箱草图',
      path: CANVAS_DOC_PATH,
      kind: 'canvas',
      text: CANVAS_TEXT,
      revision: 1,
      createdAt: itemNow,
      updatedAt: itemNow,
    }
    const canvasEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'workitem.created',
      actor: 'topic',
      payload: { item: canvasItem },
    }])
    for (const event of canvasEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })

    const canvasPlan = (await store.snapshot()).plans.get(PLAN_ID)
    if (canvasPlan === undefined) throw new Error(`live 种子计划不存在：${PLAN_ID}`)
    const linkedCanvasTask: Task = {
      ...canvasTask,
      workItemId: canvasItem.workItemId,
      planRev: canvasPlan.rev + 1,
    }
    const canvasLinkEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'plan.patched',
      actor: 'topic',
      payload: {
        planId: PLAN_ID,
        fromRev: canvasPlan.rev,
        toRev: canvasPlan.rev + 1,
        patch: {
          planId: PLAN_ID,
          baseRev: canvasPlan.rev,
          reason: `关联工作项 ${canvasItem.workItemId}`,
          ops: [],
        },
        features: [],
        tasks: [linkedCanvasTask],
      },
    }])
    for (const event of canvasLinkEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const seedCanvasAnnotations = async (itemNow: IsoTime): Promise<void> => {
    // 固定建议 / 批注 id，不占 newSuggestionId / newThreadId 的序号（W1 的运行时建议从 SG3 开始，批注从 TH2 开始）。
    const canvasSuggestion: ElementSuggestion = {
      suggestionId: 'SG-canvas-demo',
      workItemId: CANVAS_WORK_ITEM,
      threadId: null,
      changes: [
        { elementId: 'box-a', baseVersion: 1, element: { ...CANVAS_BOX_A, x: 60 } },
        { elementId: 'text-a', baseVersion: 1, element: { ...CANVAS_TEXT_A, x: 80 } },
      ],
      author: 'topic',
      rationale: '把入口框和文字一起右移，和后面的箭头对齐。',
      status: 'open',
      createdAt: itemNow,
      resolvedAt: null,
    }
    const canvasSuggestionEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'suggestion.elements_proposed',
      actor: 'topic',
      payload: { suggestion: canvasSuggestion },
    }])
    for (const event of canvasSuggestionEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })

    const canvasThread: AnnotationThread = {
      threadId: 'TH-canvas-demo',
      workItemId: CANVAS_WORK_ITEM,
      anchor: null,
      element: { elementId: 'box-b', label: '统一收件箱', revision: 1 },
      anchorStatus: 'exact',
      comments: [{
        commentId: 'C-canvas-demo',
        author: 'user',
        body: '这个框能再宽一点吗？',
        createdAt: itemNow,
      }],
      resolved: false,
      askedAt: null,
      askedSessionId: null,
      createdAt: itemNow,
    }
    const canvasThreadEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'annotation.added',
      actor: 'user',
      payload: { thread: canvasThread },
    }])
    for (const event of canvasThreadEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const seedNotesWorkItem = async (itemNow: IsoTime): Promise<void> => {
    // 工作室的第二张文档卡：没有批注与建议，用来验证「只看有待处理的」筛选。
    const notesItem: WorkItem = {
      workItemId: 'W4',
      planId: PLAN_ID,
      taskId: null,
      title: '收件箱验收记录',
      path: 'docs/p6-inbox-notes.md',
      kind: 'markdown',
      text: [
        '# 收件箱验收记录',
        '',
        '- 统一收件箱的三种来源已接入',
        '- 窄栏只保留任务号、标题、状态',
        '- 待确认：列表里是否显示来源计划',
        '',
      ].join('\n'),
      revision: 1,
      createdAt: itemNow,
      updatedAt: itemNow,
    }
    const notesEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'workitem.created',
      actor: 'topic',
      payload: { item: notesItem },
    }])
    for (const event of notesEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const seedStudioDemo = async (board: SeedDispatch): Promise<void> => {
    // T-0044 的种子（仅左侧主区工作室演示）：一份输出、一份上传、一份链接资料；
    // 再提交一份重规划提案，让报告卡也有内容。其他演示不开工作室，避免多出收件箱条目。
    if (options.studio === true) {
      await studioCommands.addAsset({
        role: 'output',
        source: 'file',
        title: '导出示例页',
        location: 'out/demo/export-demo.html',
        sessionId: board.sessionId,
        taskId: BOARD_TASK,
      })
      ports.clock.advance(1 * 60)
      await studioCommands.addAsset({
        role: 'input',
        source: 'upload',
        title: '竞品导出流程.png',
        location: 'uploads/竞品导出流程.png',
        sessionId: null,
        taskId: null,
      })
      ports.clock.advance(1 * 60)
      await studioCommands.addAsset({
        role: 'input',
        source: 'link',
        title: 'RFC 4180 CSV 规范',
        location: 'https://www.rfc-editor.org/rfc/rfc4180',
        sessionId: null,
        taskId: null,
      })

      const current = (await store.snapshot()).plans.get(PLAN_ID)
      if (current === undefined) throw new Error(`live 工作室种子计划不存在：${PLAN_ID}`)
      const submitted = await patches.submitPatch(seedPatch(current.rev), 'planner')
      if (submitted.status !== 'proposed') {
        throw new Error(`live 工作室重规划未成为提案：${submitted.status}`)
      }
    }
  }

  const seedMergeDemo = async (blocked: SeedDispatch, planRev: number): Promise<void> => {
    // P7 合并演示（?merge=1）：T1 收到回答后完成、评审通过、经合并锁合并。
    if (mergeDemo) {
      const before = await store.snapshot()
      const blockedItem = [...before.inbox.values()].find((item) => item.taskId === BLOCKED_TASK && item.resolvedAt === null)
      if (blockedItem === undefined) throw new Error('live 合并演示：找不到 T1 的受阻条目')
      ports.clock.advance(2 * 60)
      await resolver.resolve({ itemId: blockedItem.itemId, actionId: 'answer', note: '标题带来源计划的名称' })
      ports.clock.advance(3 * 60)
      await orchestrator.taskReport(
        { topicId: blocked.topicId, sessionId: blocked.sessionId },
        {
          kind: 'done',
          taskId: BLOCKED_TASK,
          planRev,
          body: '收件箱统一来源完成',
          handoff: {
            summary: '三种来源合进同一个收件箱',
            head: 'lab-inbox-head',
            changedPaths: ['web/src/panel/inbox.tsx'],
            commands: [{ command: 'npm run check', exitCode: 0 }],
            openQuestions: [],
            outputs: [],
          },
        },
      )
      ports.clock.advance(1 * 60)
      await orchestrator.recordReview(BLOCKED_TASK, 'pass', '')
      const ready = await store.snapshot()
      const task = ready.tasks.get(BLOCKED_TASK)
      const feature = task === undefined ? undefined : ready.features.get(task.featureId)
      if (task === undefined || feature === undefined) throw new Error('live 合并演示：T1 不在快照里')
      const merged = await mergeFlow.merge({
        task,
        feature,
        head: 'lab-inbox-head',
        changedPaths: ['web/src/panel/inbox.tsx'],
        gates: [{ command: 'npm run check', exitCode: 0 }],
        requiredGates: ['npm run check'],
        review: { head: 'lab-inbox-head', verdict: 'pass' },
        otherFeatures: [...ready.features.values()],
        inFlight: [],
      })
      if (merged.status !== 'merged') throw new Error(`live 合并演示未合并：${merged.status}`)
    }
  }

  const seedInterjectDemo = async (): Promise<void> => {
    // P7 插话演示（?interject=1）：用户插一条规则、一条新需求，都直接执行。
    if (interjectDemo) {
      ports.clock.advance(60)
      const policy = await interjections.interject({ planId: PLAN_ID, kind: 'policy', text: '提交信息一律用中文' })
      if (!policy.ok) throw new Error(`live 插话演示（规则）失败：${policy.summary}`)
      ports.clock.advance(60)
      const request = await interjections.interject({ planId: PLAN_ID, kind: 'request', text: '收件箱再加一个按来源筛选' })
      if (!request.ok) throw new Error(`live 插话演示（新需求）失败：${request.summary}`)
    }
  }

  const seedInspectDemo = async (): Promise<void> => {
    // P7 会话巡检演示（?inspect=1）：R1 提醒会话，R7 进收件箱。
    if (inspectDemo) {
      const running = [...(await store.snapshot()).assignments.values()]
        .find((entry) => entry.state !== 'released' && entry.sessionId !== null)
      if (running === undefined || running.sessionId === null) throw new Error('live 巡检演示：没有在跑的会话')
      ports.clock.advance(60)
      ports.sessions.recordToolCall(running.sessionId, {
        at: ports.clock.now(), tool: 'bash', command: 'sleep 60 && gh pr checks 42', exitCode: 0, writtenPaths: [], output: '',
      })
      ports.clock.advance(60)
      ports.sessions.recordToolCall(running.sessionId, {
        at: ports.clock.now(), tool: 'bash', command: 'gh pr merge 42 --squash', exitCode: 0, writtenPaths: [], output: '',
      })
      await createSessionInspector({ projectId: PROJECT_ID, ports, store, newInboxItemId }).inspect()
    }
  }

  const seedRunParamsDemo = async (): Promise<void> => {
    // P7 运行参数演示（?runparams=1）：设计稿 docs/design/p7/run-params.png 的值。
    if (runParamsDemo) {
      ports.clock.advance(60)
      await runParams.setProjectDefaults({
        blackoutWindows: [{ from: '09:00', to: '12:00' }],
        subagentModel: 'deepseek-flash',
        router: { model: 'deepseek-flash', effort: 'low' },
        autonomy: 'auto-low',
        lowRiskSelfMerge: true,
        budgets: { ...DEFAULT_RUN_PARAMS.budgets, tokens: 1_200_000, wallClockMinutes: 360 },
      })
      ports.clock.advance(60)
      await runParams.setRunParams(PLAN_ID, { models: { ...DEFAULT_RUN_PARAMS.models, topic: 'deepseek-pro' } })
      const current = (await store.snapshot()).plans.get(PLAN_ID)
      if (current === undefined) throw new Error(`live 运行参数演示的计划不存在：${PLAN_ID}`)
      const at = ports.clock.now()
      const locked = await ports.events.append([{
        at,
        projectId: PROJECT_ID,
        type: 'plan.policy_changed',
        actor: 'master',
        payload: {
          planId: PLAN_ID,
          rev: current.rev + 1,
          policiesRev: current.policiesRev + 1,
          added: { policyId: 'r2', text: '子代理（reviewer 除外）一律用 deepseek-flash', enforcedBy: 'subagentModel', createdAt: at },
          removedPolicyId: null,
        },
      }])
      for (const event of locked) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
    }
  }

  const seedDecisionsDemo = async (): Promise<void> => {
    // P7 决策记录演示（?decisions=1）。
    if (decisionsDemo) {
      // 正文里的日期换成核心时钟的本地日期，与记录的 date 一致。
      const dated = (body: string): string => body.replaceAll('2026-12-06', localDate(ports.clock.now(), DEFAULT_RUN_PARAMS.utcOffsetMinutes))
      for (const seed of SEED_DECISIONS) {
        ports.clock.advance(60)
        const proposed = await decisions.propose({ title: seed.title, class: seed.class, body: dated(seed.proposed), planId: PLAN_ID })
        if (!proposed.ok || proposed.decisionId === null) throw new Error(`live 决策演示失败：${proposed.summary}`)
        if (seed.resolved === null) continue
        ports.clock.advance(60)
        const resolved = await decisions.resolve({ decisionId: proposed.decisionId, status: seed.resolved.status, body: dated(seed.resolved.body) })
        if (!resolved.ok) throw new Error(`live 决策演示失败：${resolved.summary}`)
      }
    }
  }

  const seedDemoPatch = async (): Promise<void> => {
    // T-0034 的演示补丁：种子跑完后提交，计划是 manual，因此成为待批准的提案。
    if (options.demoPatch === true) {
      const current = (await store.snapshot()).plans.get(PLAN_ID)
      if (current === undefined) throw new Error(`live 演示补丁的计划不存在：${PLAN_ID}`)
      const submitted = await patches.submitPatch(seedPatch(current.rev), 'planner')
      if (submitted.status !== 'proposed') {
        throw new Error(`live 演示补丁未成为提案：${submitted.status}`)
      }
    }
  }

  const runSeed = async (): Promise<number> => {
    const planRev = await seedPlanImport()
    const { blocked, board } = await seedInitialRound()
    await seedBlockedReport(blocked, planRev)
    await seedBoardProgress(board, planRev)
    await seedReconcile()
    await seedPlanPolicy()
    const itemNow = ports.clock.now()
    await seedDocWorkItem(itemNow)
    await seedDiagramWorkItem(itemNow)
    await seedDocAnnotations()
    await seedDiagramSuggestion(itemNow)
    await seedCanvasWorkItem(itemNow)
    await seedCanvasAnnotations(itemNow)
    await seedNotesWorkItem(itemNow)
    await seedStudioDemo(board)
    await seedMergeDemo(blocked, planRev)
    await seedInterjectDemo()
    await seedInspectDemo()
    await seedRunParamsDemo()
    await seedDecisionsDemo()
    await seedDemoPatch()
    return ports.events.head()
  }

  let started: Promise<number> | null = null
  // P7：种子跑完后，核心时钟随 SSE 心跳前进（每次一个心跳间隔），视图的「现在」跟着走；hb=0（截图）时不动。
  let seeded = false
  if (stream.heartbeatMs > 0) {
    stream.subscribe((event) => {
      if (event.type === 'heartbeat' && seeded) ports.clock.advance(stream.heartbeatMs / 1000)
    })
  }

  return {
    start() {
      started ??= runSeed().then((seq) => {
        seeded = true
        return seq
      })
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
        runParams: plan === null
          ? projectRunParamsDefaults(projection.projectRunParams)
          : effectiveRunParams(projectRunParamsDefaults(projection.projectRunParams), plan).params,
        patchProposals: [...projection.proposals.values()].sort(
          (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
        ),
        suspensions: projection.suspensions,
        projectRunParams: projection.projectRunParams,
      }
    },

    async runtime() {
      const [projection, topicList, sessions, events] = await Promise.all([
        store.snapshot(),
        topics.list(),
        ports.sessions.listSessions(),
        ports.events.read(),
      ])
      return runtimeView({ now: ports.clock.now(), projection, topics: topicList, sessions, events })
    },

    async notifications() {
      const [projection, topicList, events] = await Promise.all([
        store.snapshot(),
        topics.list(),
        ports.events.read(),
      ])
      return notificationsView({ events, projection, topics: topicList })
    },
    async planTimeline(planId) {
      const [projection, events] = await Promise.all([store.snapshot(), ports.events.read()])
      const plan = projection.plans.get(planId)
      if (plan === undefined) throw new Error(`计划不存在：${planId}`)
      return planTimeline({
        now: ports.clock.now(),
        plan,
        features: [...projection.features.values()],
        tasks: [...projection.tasks.values()],
        assignments: [...projection.assignments.values()],
        events,
      })
    },

    async resolveInbox(itemId, actionId, note) {
      if (actionId === 'apply_patch' || actionId === 'reject_patch') {
        if (await resolvePatchInbox(itemId, actionId, note)) return
      }
      await resolver.resolve({ itemId, actionId, note })
    },

    async submitPatch(patch) {
      const sinceSeq = await ports.events.head()
      const result = await patches.submitPatch(patch, 'planner')
      if (result.status === 'applied' && result.rev !== null) {
        await notifyCancelled(patch, result.rev, sinceSeq)
      }
      return result
    },

    setProjectRunParams(patch) {
      return runParams.setProjectDefaults(patch)
    },

    setRunParams(planId, patch) {
      return runParams.setRunParams(planId, patch)
    },

    workItems,

    studioCommands,

    async workItem(workItemId) {
      return workItemView(await readWorkItems(), workItemId)
    },

    async workItemsForTask(taskId) {
      const projection = await readWorkItems()
      return [...projection.items.values()].filter((item) => item.taskId === taskId)
    },

    async workItemViews() {
      const projection = await readWorkItems()
      const views: WorkItemView[] = []
      for (const item of projection.items.values()) {
        const view = workItemView(projection, item.workItemId)
        if (view !== null) views.push(view)
      }
      return views.sort((left, right) => (
        Date.parse(right.item.updatedAt) - Date.parse(left.item.updatedAt)
        || left.item.workItemId.localeCompare(right.item.workItemId)
      ))
    },

    async studioSnapshot() {
      const events = await ports.events.read()
      const plans = await store.snapshot()
      const assets = projectStudioAssets(EMPTY_STUDIO_ASSETS, events)
      const workItemProjection = projectWorkItems(EMPTY_WORK_ITEMS, events)
      const entries = studioEntries({ plans, workItems: workItemProjection, assets, decisions: projectDecisions(events), reviews: projectReviews(events) })
      const views: WorkItemView[] = []
      for (const item of workItemProjection.items.values()) {
        const view = workItemView(workItemProjection, item.workItemId)
        if (view !== null) views.push(view)
      }
      return { assets, entries, views }
    },

    async activity() {
      const events = await ports.events.read()
      const plans = await store.snapshot()
      return activityEntries(events, { plans, workItems: projectWorkItems(EMPTY_WORK_ITEMS, events) })
    },

    async runParamChanges() {
      return runParamChanges(await ports.events.read())
    },

    async memory() {
      return projectMemoryView({
        now: ports.clock.now(),
        projection: await store.snapshot(),
        events: await ports.events.read(),
      })
    },

    memoryCommands,

    async decisions() {
      const records = [...projectDecisions(await ports.events.read()).values()]
      return records.sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || left.decisionId.localeCompare(right.decisionId))
    },

    async revokeInterjection(interjectionId) {
      try {
        await interjections.revoke(interjectionId)
        return null
      } catch (error) {
        if (!(error instanceof InterjectionError)) throw error
        if (error.code === 'already_revoked') return '这条插话已经撤回过了'
        if (error.code === 'not_revocable') return '已经生效，不能再撤回'
        return '找不到这条插话'
      }
    },
  }
}

export interface LiveProjectionState {
  readonly projection: Projection
  readonly runtime: RuntimeView | null
  /** 当前计划的甘特叠加区间；首屏与 snapshot 一起取，loaded 之前就绪。 */
  readonly timeline: PlanTimeline | null
  readonly loaded: boolean
}

const INITIAL_LIVE_STATE: LiveProjectionState = {
  projection: EMPTY_PROJECTION,
  runtime: null,
  timeline: null,
  loaded: false,
}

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
    let runtime: RuntimeView | null = null
    let timeline: PlanTimeline | null = null
    let pending: DomainEvent[] = []

    const publish = (): void => {
      setState({ projection, runtime, timeline, loaded })
    }

    const refreshRuntime = (): void => {
      const targetSeq = projection.seq
      void core.runtime().then(
        (nextRuntime) => {
          if (disposed || nextRuntime.seq < targetSeq) return
          runtime = nextRuntime
          publish()
        },
        (error: unknown) => {
          console.error('live 运行态加载失败', error)
        },
      )
    }

    const refreshTimeline = (): void => {
      const plan = pickPlan(projection)
      const targetSeq = projection.seq
      if (plan === null) {
        timeline = null
        publish()
        return
      }
      void core.planTimeline(plan.planId).then(
        (nextTimeline) => {
          // 投影又前进了就等下一轮刷新，避免把旧时间线盖到新画面上。
          if (disposed || targetSeq !== projection.seq) return
          timeline = nextTimeline
          publish()
        },
        (error: unknown) => {
          console.error('live 计划时间线加载失败', error)
        },
      )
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
      refreshRuntime()
      refreshTimeline()
    }

    function load(): void {
      loaded = false
      pending = []
      void Promise.all([core.snapshot(), core.runtime()]).then(
        async ([snapshot, nextRuntime]) => {
          if (disposed) return
          const nextProjection = projectionFromSnapshot(snapshot)
          const plan = pickPlan(nextProjection)
          let nextTimeline: PlanTimeline | null = null
          if (plan !== null) {
            try {
              nextTimeline = await core.planTimeline(plan.planId)
            } catch (error) {
              console.error('live 计划时间线加载失败', error)
            }
          }
          if (disposed) return
          projection = nextProjection
          runtime = nextRuntime
          timeline = nextTimeline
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
