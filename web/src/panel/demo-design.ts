/**
 * ?demo=design（Antigravity 第 0 步 foundation）：按设计稿 13 块画板构造的演示数据。
 *
 * 与 ?demo=live 走完全相同的核心与事件（createMemoryPorts + createPlanStore + createOrchestrator +
 * createReconciler + createInboxResolver + createPatchCommands + createDecisions + createWorkItemCommands +
 * createStudioCommands），不绕过协议；时钟固定在设计稿的 19:24（UTC+8，2026-12-10T11:24:00.000Z）。
 *
 * 计划 v2「导出功能」：
 * - 3 个 Feature：后端 export API（T1、T2）、前端导出（T4、T6）、文档（T5、T7）；
 * - T1 已完成（18:31–18:52，21 分）；T2 运行中（18:52 起，32 分，38 万 token）；
 * - T4 受阻（schema.ts 跨主题冲突，19:21 进收件箱）；T5 疑似停滞（18:52 空闲，19:02 询问，19:19 无响应进收件箱）；
 * - T6、T7 排队；补丁 v3 提案（T4 拆成 T4a、T4b，19:22 进收件箱）；
 * - 19:24 收件箱按设计稿文案补 6 条（含权限审批）；核心自动生成的两条同事项历史条目先关闭，避免同一件事两行；
 * - 工作项 W1（docs/export.md）、W2（docs/diagrams/export-flow.mmd）、W3（design/export-dialog.excalidraw）；
 * - 规则 r1 / r2、决策记录 2 条、运行参数（项目默认 + 本计划覆盖主题会话模型）、工作室资料 3 条。
 */
import { createMemoryPorts, MemoryMergeHost } from '../../../src/adapters/memory/index.ts'
import {
  activityEntries,
  anchorFromRange,
  createDecisions,
  createInboxResolver,
  createInterjections,
  createMemoryCommands,
  createMergeFlow,
  createOrchestrator,
  createPatchCommands,
  createPlanStore,
  createReconciler,
  createRunParamsCommand,
  createSessionObserver,
  createStudioCommands,
  createWorkItemCommands,
  effectiveRunParams,
  EMPTY_STUDIO_ASSETS,
  EMPTY_WORK_ITEMS,
  handleCoworkPlan,
  InterjectionError,
  notificationsView,
  patchNotices,
  planTimeline as buildPlanTimeline,
  projectDecisions,
  projectMemoryView,
  projectRunParamsDefaults,
  projectReviews,
  projectStudioAssets,
  projectWorkItems,
  runParamChanges,
  runtimeView,
  serializeCanvasScene,
  studioEntries,
  workItemView,
  type InboxResolver,
  type PatchCommands,
  type PlanStore,
  type WorkItemProjection,
} from '../../../src/core/index.ts'
import {
  DEFAULT_RUN_PARAMS,
  PROTOCOL_VERSION,
  type ActivityEntry,
  type AnnotationThread,
  type ArtifactRef,
  type CanvasElement,
  type ElementSuggestion,
  type FeatureDraft,
  type InboxAction,
  type InboxItem,
  type InboxItemId,
  type Interjection,
  type IsoTime,
  type NotificationsView,
  type PlanDraft,
  type PlanId,
  type PlanPatch,
  type PlanTimeline,
  type Policy,
  type ProjectId,
  type SessionId,
  type Suggestion,
  type TaskDraft,
  type ToolCaller,
  type WorkItem,
  type WorkItemId,
  type WorkItemView,
} from '../../../src/protocol/index.ts'
import type { SimulatedEventStream } from '../host/host-sim.ts'
import { MemoryTopicDirectory } from '../host/memory-topics.ts'
import { pickPlan, type LiveCore } from './live.ts'

const PROJECT_ID: ProjectId = 'proj-design'
const PLAN_ID = 'plan-export'
/** 运行总览画板的历史合并：一条已取消的历史计划 + 一个已合并任务，只为 notificationsView 生成合并通知。 */
const HISTORY_PLAN_ID = 'plan-api-history'
const HISTORY_TASK_ID = 'T-api-history'
const MASTER: ToolCaller = { role: 'master', sessionId: 'design-master', delegationDepth: 0, topicId: null }

/** 本地 UTC+8 时间 → ISO 字符串（2026-12-10；day 可指定 12 月 11 日的截止时间）。 */
function atLocal(hh: number, mm: number, day = 10): IsoTime {
  const utcHour = hh - 8
  const hhStr = String(utcHour).padStart(2, '0')
  const mmStr = String(mm).padStart(2, '0')
  return `2026-12-${String(day).padStart(2, '0')}T${hhStr}:${mmStr}:00.000Z`
}

const W1_ID: WorkItemId = 'W1'
const W2_ID: WorkItemId = 'W2'
const W3_ID: WorkItemId = 'W3'

/**
 * Studio.dc.html 右半边默认可见的 7 条活动（420×776，下面还有「更早 9 条」）。
 *
 * 这 7 条的 label / text / detail 组合无法由 activityEntries 的固定文案表生成
 * （每条缺什么见交付说明），所以只保留这 7 条 fixture；更早的 9 条由种子事件
 * 经 activityEntries 生成，种子之后新产生的事件也照常生成并排在最前面。
 */
const DESIGN_ACTIVITY: readonly ActivityEntry[] = [
  { seq: 1006, at: atLocal(19, 24), category: 'plan', label: '计划 · L2', text: '补丁 v3 已生成，等你审核', detail: '规划器', planId: PLAN_ID, taskId: null, target: { kind: 'inbox', itemId: 'I3' } },
  { seq: 1005, at: atLocal(19, 21), category: 'plan', label: '计划 · 裁决', text: 'schema.ts 冲突按排序处理', detail: '你 · 收件箱', planId: PLAN_ID, taskId: null, target: null },
  { seq: 1004, at: atLocal(19, 18), category: 'asset', label: '资料 · 报告', text: '评审报告：T2 export API · pass', detail: 'reviewer 子代理', planId: PLAN_ID, taskId: 'T2', target: { kind: 'work-item', workItemId: W2_ID } },
  { seq: 1003, at: atLocal(19, 5), category: 'rule', label: '规则', text: 'r2 生效，送达 2/2 个在跑会话', detail: '你 · 主会话 · 项目记忆', planId: PLAN_ID, taskId: null, target: null },
  { seq: 1002, at: atLocal(18, 58), category: 'merge', label: '合并', text: '导出 API 合入 main · a1c9e02', detail: '主题「导出 API」· 按许可自行合并', planId: PLAN_ID, taskId: 'T1', target: null },
  { seq: 1001, at: atLocal(18, 52), category: 'plan', label: '计划 · L1 自动', text: 'T3 并入 T2', detail: '调度器', planId: PLAN_ID, taskId: null, target: null },
  { seq: 1000, at: atLocal(18, 47), category: 'topic', label: '主题', text: '导出 API 轮换到续 2 · 上下文 352k', detail: '路由器', planId: PLAN_ID, taskId: 'T2', target: null },
]

/** 设计稿默认 7 条里最早的是 18:47；18:47 及更早的条目（「更早 9 条」）由种子事件生成。 */
const DESIGN_ACTIVITY_OLDEST = atLocal(18, 47)

const W1_QUOTE_BOM = 'UTF-8 带 BOM'
const W1_QUOTE_MAIL = '邮件'
/** 表格最后一行的尾标记：建议插入块挂在这里，接受后正好落在表格下方。 */
const W1_QUOTE_TABLE_TAIL = '程序处理 |'
const BOM_NOTE = 'Excel 打开中文 CSV 需要 BOM，否则会乱码。'
const W1_DOC = [
  '# 导出数据',
  '',
  '导出功能把当前视图的数据保存为 CSV 或 JSON 文件，不改动原始数据。',
  '',
  '## 文件格式',
  '',
  '| 格式 | 编码 | 适合 |',
  '| --- | --- | --- |',
  '| CSV | UTF-8 带 BOM | Excel、表格工具 |',
  '| JSON | UTF-8 | 程序处理 |',
  '',
  '## 导出流程',
  '',
  '[导出流程图 · 点击在新标签打开 · ⌘ 点击在分栏打开](docs/diagrams/export-flow.mmd "打开导出流程图")',
  '',
  '大文件会在后台生成，完成后通过邮件提醒你。',
  '',
].join('\n')

/** scene=work-item-edit（WorkItemDoc.dc.html）：包含快速开始、内联 Mermaid 块与注意事项清单的后续版本。 */
const W1_EDIT_DOC = [
  '# 导出数据',
  '',
  '导出功能把当前视图的数据保存为 CSV 或 JSON 文件，不改动原始数据。',
  '',
  '## 快速开始',
  '',
  '1. 打开要导出的列表。',
  '2. 点击右上角「**导出**」，选择格式。',
  '3. 文件下载到浏览器的默认目录。',
  '',
  '## 文件格式',
  '',
  '| 格式 | 编码 | 适合 |',
  '| --- | --- | --- |',
  '| CSV | UTF-8 带 BOM | Excel、表格工具 |',
  '| JSON | UTF-8 | 程序处理 |',
  '',
  '## 导出流程',
  '',
  '```mermaid',
  'flowchart LR',
  '  选择范围 --> 选择格式 --> 后台生成 --> 下载',
  '```',
  '',
  '大文件会在后台生成，完成后通过邮件提醒你。',
  '',
  '## 注意事项',
  '',
  '- [x] 超过 10 万行时分批导出',
  '- [ ] 补充权限说明',
  '',
].join('\n')

const W2_SUGGEST_QUOTE = 'D --> F[站内通知]'
const W2_DIAGRAM_REVISIONS = [
  [
    'flowchart TD',
    '  A[用户点击导出] --> B[选择范围与格式]',
  ].join('\n'),
  [
    'flowchart TD',
    '  A[用户点击导出] --> B[选择范围与格式]',
    '  B --> C{数据量 > 10 万？}',
  ].join('\n'),
  [
    'flowchart TD',
    '  A[用户点击导出] --> B[选择范围与格式]',
    '  B --> C{数据量 > 10 万？}',
    '  C --是--> D[后台生成]',
  ].join('\n'),
  [
    'flowchart TD',
    '  A[用户点击导出] --> B[选择范围与格式]',
    '  B --> C{数据量 > 10 万？}',
    '  C --是--> D[后台生成]',
    '  C --否--> E[直接下载]',
  ].join('\n'),
  [
    'flowchart TD',
    '  A[用户点击导出] --> B[选择范围与格式]',
    '  B --> C{数据量 > 10 万？}',
    '  C --是--> D[后台生成]',
    '  C --否--> E[直接下载]',
    '  D --> F[站内通知]',
  ].join('\n'),
  [
    'flowchart TD',
    '  A[用户点击导出] --> B[选择范围与格式]',
    '  B --> C{数据量 > 10 万？}',
    '  C --是--> D[后台生成]',
    '  C --否--> E[直接下载]',
    '  D --> F[站内通知]',
    '  E --> G[完成',
    '  F --> ',
  ].join('\n'),
] as const
const W2_DIAGRAM = W2_DIAGRAM_REVISIONS[W2_DIAGRAM_REVISIONS.length - 1]
const W2_REVISION = W2_DIAGRAM_REVISIONS.length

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
  strokeColor = '#1f1f1f',
  backgroundColor = '#ffffff',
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
    strokeColor,
    backgroundColor,
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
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

function canvasRect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  strokeColor = '#1f1f1f',
  backgroundColor = '#ffffff',
): CanvasElement {
  return canvasBase(id, 'rectangle', x, y, width, height, strokeColor, backgroundColor)
}

function canvasText(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  strokeColor = '#1f1f1f',
  fontSize = 14,
): CanvasElement {
  return {
    ...canvasBase(id, 'text', x, y, width, height, strokeColor, 'transparent'),
    roundness: null,
    text,
    originalText: text,
    fontSize,
    fontFamily: 2,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    lineHeight: 1.25,
  }
}

function canvasLine(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  points: ReadonlyArray<readonly [number, number]>,
  strokeColor = '#1f1f1f',
): CanvasElement {
  return {
    ...canvasBase(id, 'line', x, y, width, height, strokeColor, 'transparent'),
    roundness: null,
    points: points.map(([px, py]) => [px, py]),
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: null,
  }
}

const DEG = Math.PI / 180
const DIALOG_FRAME = { ...canvasRect('dialog-frame', 301, 111, 458, 328, '#1f1f1f', '#ffffff'), angle: -0.4 * DEG, roundness: { type: 3, value: 6 } }
const DIALOG_TITLE = { ...canvasText('dialog-title', 326, 126, 80, 24, '导出数据', '#1f1f1f', 18), fontFamily: 1 }
const FORMAT_LABEL = canvasText('format-label', 324, 184, 36, 20, '格式', '#1f1f1f', 14)
const FORMAT_CSV_BOX = { ...canvasRect('format-csv-box', 381, 175, 108, 34, '#1f1f1f', '#ffffff'), roundness: { type: 3, value: 6 } }
const FORMAT_CSV = canvasText('format-csv', 416, 184, 48, 18, '○ CSV', '#1f1f1f', 13)
const FORMAT_JSON_BOX = { ...canvasRect('format-json-box', 505, 175, 108, 34, '#1f1f1f', '#e8f0fe'), roundness: { type: 3, value: 6 } }
const FORMAT_JSON = canvasText('format-json', 534, 184, 54, 18, '● JSON', '#1f1f1f', 13)
const FILTER_BOX = { ...canvasRect('filter-box', 325, 238, 18, 18, '#1f1f1f', '#ffffff'), roundness: { type: 3, value: 3 } }
const FILTER_CHECK = canvasText('filter-check', 352, 238, 116, 20, '仅导出当前筛选', '#1f1f1f', 14)
const DIVIDER_LINE = { ...canvasLine('divider-line', 324, 287, 410, 0, [[0, 0], [410, 0]]), angle: 0.3 * DEG }
const BTN_CANCEL = { ...canvasRect('btn-cancel', 521, 371, 98, 42, '#1f1f1f', '#ffffff'), roundness: { type: 3, value: 6 } }
const BTN_CANCEL_TEXT = canvasText('btn-cancel-text', 556, 384, 30, 18, '取消', '#1f1f1f', 14)
const BTN_EXPORT = { ...canvasRect('btn-export', 637, 371, 102, 42, '#1f1f1f', '#e6f4ea'), roundness: { type: 3, value: 6 } }
const BTN_EXPORT_TEXT = canvasText('btn-export-text', 674, 384, 30, 18, '导出', '#1f1f1f', 14)
const NOTE_LINE = canvasLine('note-line', 748, 410, 120, 0, [[0, 0], [120, 0]])
const NOTE_BOX = { ...canvasRect('note-box', 871, 371, 196, 65, '#1f1f1f', '#fff4c2'), angle: 1 * DEG, roundness: { type: 3, value: 4 } }
const NOTE_TEXT = { ...canvasText('note-text', 884, 384, 170, 40, '完成后弹出站内通知，不再发\n邮件', '#1f1f1f', 13), angle: 1 * DEG }

const W3_CANVAS = serializeCanvasScene({
  elements: [
    DIALOG_FRAME,
    DIALOG_TITLE,
    FORMAT_LABEL,
    FORMAT_CSV_BOX,
    FORMAT_CSV,
    FORMAT_JSON_BOX,
    FORMAT_JSON,
    FILTER_BOX,
    FILTER_CHECK,
    DIVIDER_LINE,
    BTN_CANCEL,
    BTN_CANCEL_TEXT,
    BTN_EXPORT,
    BTN_EXPORT_TEXT,
    NOTE_LINE,
    NOTE_BOX,
    NOTE_TEXT,
  ],
  appState: { scrollX: 0, scrollY: 0, selectedElementIds: { 'dialog-title': true } },
  files: {},
})

function taskContract(input: {
  readonly objective: string
  readonly acceptance: readonly string[]
  readonly inScope: readonly string[]
  readonly inputs?: readonly ArtifactRef[]
  readonly tokens: number
  readonly size?: 'S' | 'M' | 'L'
  readonly minutes?: number
  readonly reviewPolicy?: 'none' | 'independent'
}): TaskDraft['contract'] {
  return {
    objective: input.objective,
    acceptance: [...input.acceptance],
    inScope: [...input.inScope],
    outOfScope: [],
    inputs: [...(input.inputs ?? [])],
    outputs: [],
    estimate: {
      size: input.size ?? 'M',
      tokens: input.tokens,
      ...(input.minutes === undefined ? {} : { minutes: input.minutes }),
    },
    risk: 'low',
    affinity: { featureId: null, topicId: null },
    reviewPolicy: input.reviewPolicy ?? 'independent',
  }
}

const TOPIC_API_ID = 'topic-export-api'
const TOPIC_UI_ID = 'topic-export-btn'
const TOPIC_DOC_ID = 'topic-export-doc'
const TOPIC_TEST_ID = 'topic-test-suite'

function designDraft(studioScene = false, isTopicsScene = false, isMainOverview = false): PlanDraft {
  const features: readonly FeatureDraft[] = [
    { featureId: 'F-api', title: '后端 export API', dependsOn: [], topicId: TOPIC_API_ID, ownedScope: ['src/domains/export/', 'src/store/schema.ts'] },
    { featureId: 'F-ui', title: '前端导出', dependsOn: [], topicId: TOPIC_UI_ID, ownedScope: ['web/src/export/'] },
    { featureId: 'F-doc', title: '文档', dependsOn: [], topicId: TOPIC_DOC_ID, ownedScope: ['docs/export.md', 'docs/diagrams/export-flow.mmd', 'design/export-dialog.excalidraw'] },
    ...(isTopicsScene ? [{ featureId: 'F-test', title: '测试补全', dependsOn: [], topicId: TOPIC_TEST_ID, ownedScope: ['tests/export/'] }] : []),
  ]
  const rfcInput: readonly ArtifactRef[] = studioScene
    ? [{ kind: 'doc', ref: 'https://www.rfc-editor.org/rfc/rfc4180', fromTaskId: null }]
    : []
  const tasks: readonly TaskDraft[] = [
    {
      taskId: 'T1',
      featureId: 'F-api',
      title: 'schema 扩展',
      dependsOn: [],
      contract: taskContract({
        objective: '扩展导出任务与分页游标所需的存储 schema',
        acceptance: ['单测通过，兼容既有数据'],
        inScope: ['src/store/schema.ts'],
        tokens: 200_000,
        size: 'S',
        minutes: 30,
        reviewPolicy: 'none',
      }),
    },
    {
      taskId: 'T2',
      featureId: 'F-api',
      title: 'export API',
      dependsOn: ['T1'],
      contract: taskContract({
        objective: '实现 CSV / JSON 导出接口与 cursor 分页流式输出',
        acceptance: ['支持 UTF-8 BOM 与大文件后台生成'],
        inScope: ['src/domains/export/', 'src/store/schema.ts'],
        inputs: rfcInput,
        tokens: 380_000,
        size: 'M',
        /**
         * 设计稿甘特 T2 的合并估计是 19:37（45 分），但临界路径要自然选中 T1→T2→T6→T7：
         * 现有「最长路径」把 T1 做完的 21 分 + T2 的 56 分算成 77，与 T4 的 77 分同长；
         * T6.dependsOn 顺序把 T2 排在 T4 前面，算法在等长时取 T2。T4 的 77 分则是甘特预计段
         * 19:37–19:52 的必要值，不能动。T2 的预计段因此随调度器到 19:48。
         */
        minutes: isMainOverview ? 51 : 56,
      }),
    },
    ...(studioScene ? [{
      taskId: 'T3',
      featureId: 'F-api',
      title: '分页游标',
      dependsOn: ['T1'],
      contract: taskContract({
        objective: '实现导出接口的 cursor 分页游标（18:52 重规划并入 T2）',
        acceptance: ['10 万行顺序导出不重不漏'],
        inScope: ['src/domains/export/cursor.ts'],
        tokens: 120_000,
        size: 'S' as const,
        minutes: 20,
      }),
    }] : []),
    {
      taskId: 'T4',
      featureId: 'F-ui',
      title: '导出按钮',
      dependsOn: [],
      contract: taskContract({
        objective: '在列表右上角增加导出按钮与格式选择对话框',
        acceptance: ['支持仅导出当前筛选与站内通知提示'],
        inScope: ['web/src/export/'],
        tokens: 240_000,
        size: 'M',
        /** 设计稿甘特：T4 18:35 开工，预计 19:52 结束（等 T2 合并后 19:37 再继续）。 */
        minutes: 77,
      }),
    },
    {
      taskId: 'T5',
      featureId: 'F-doc',
      title: '使用文档',
      dependsOn: [],
      contract: taskContract({
        objective: '编写导出功能使用说明、流程图与对话框草图',
        acceptance: ['说明 CSV BOM 编码与大文件通知方式'],
        inScope: ['docs/export.md'],
        inputs: rfcInput,
        tokens: 180_000,
        size: 'M',
        minutes: 40,
      }),
    },
    {
      taskId: 'T6',
      featureId: isTopicsScene ? 'F-test' : 'F-ui',
      title: '测试补全',
      dependsOn: isTopicsScene ? ['T2'] : ['T2', 'T4'],
      contract: taskContract({
        objective: '补齐导出 API 与前端交互的端到端测试',
        acceptance: ['CSV / JSON 导出与异常路径全绿'],
        inScope: ['tests/export/'],
        tokens: 260_000,
        size: 'L',
        minutes: isMainOverview ? 61 : 50,
      }),
    },
    {
      taskId: 'T7',
      featureId: 'F-doc',
      title: '发布说明',
      dependsOn: ['T5', 'T6'],
      contract: taskContract({
        objective: '整理导出功能发布说明与升级注意事项',
        acceptance: ['包含使用入口与已知限制'],
        inScope: ['docs/release-notes.md'],
        tokens: 140_000,
        size: 'M',
        minutes: 40,
      }),
    },
  ]
  return {
    goal: '导出功能',
    autonomy: 'auto-low',
    /** 设计稿头部「截止 周五 18:00」：2026-12-11（周五）18:00 UTC+8。 */
    deadline: atLocal(18, 0, 11),
    runParams: {
      maxActiveTopics: 3,
      autonomy: 'auto-low',
      models: { ...DEFAULT_RUN_PARAMS.models, topic: 'deepseek-pro' },
    },
    features,
    tasks,
  }
}

/** 设计稿收件箱第一条「计划待确认 · v1」对应的真实草稿计划：3 个 Feature、7 个任务，等待批准。 */
function pendingDesignDraft(): PlanDraft {
  const features: readonly FeatureDraft[] = [
    { featureId: 'PF-api', title: '后端 export API', dependsOn: [], topicId: TOPIC_API_ID, ownedScope: ['src/domains/export/'] },
    { featureId: 'PF-ui', title: '前端导出', dependsOn: [], topicId: TOPIC_UI_ID, ownedScope: ['web/src/export/'] },
    { featureId: 'PF-doc', title: '文档', dependsOn: [], topicId: TOPIC_DOC_ID, ownedScope: ['docs/export-pending.md'] },
  ]
  const tasks: readonly TaskDraft[] = [
    {
      taskId: 'PT1', featureId: 'PF-api', title: 'schema 扩展', dependsOn: [],
      contract: taskContract({ objective: '扩展导出任务所需的存储 schema', acceptance: ['单测通过'], inScope: ['src/domains/export/schema.ts'], tokens: 80_000 }),
    },
    {
      taskId: 'PT2', featureId: 'PF-api', title: 'export API', dependsOn: ['PT1'],
      contract: taskContract({ objective: '实现 CSV / JSON 导出接口', acceptance: ['分页与流式输出通过单测'], inScope: ['src/domains/export/'], tokens: 160_000 }),
    },
    {
      taskId: 'PT3', featureId: 'PF-ui', title: '导出按钮', dependsOn: [],
      contract: taskContract({ objective: '列表右上角导出按钮与格式选择', acceptance: ['支持仅导出当前筛选'], inScope: ['web/src/export/button.tsx'], tokens: 120_000 }),
    },
    {
      taskId: 'PT4', featureId: 'PF-ui', title: '导出对话框', dependsOn: ['PT3'],
      contract: taskContract({ objective: '导出格式与范围选择对话框', acceptance: ['默认勾选当前筛选'], inScope: ['web/src/export/dialog.tsx'], tokens: 120_000 }),
    },
    {
      taskId: 'PT5', featureId: 'PF-doc', title: '使用文档', dependsOn: ['PT2', 'PT4'],
      contract: taskContract({ objective: '编写导出功能使用说明', acceptance: ['说明格式与通知方式'], inScope: ['docs/export-pending.md'], tokens: 80_000 }),
    },
    {
      taskId: 'PT6', featureId: 'PF-doc', title: '发布说明', dependsOn: ['PT5'],
      contract: taskContract({ objective: '整理导出功能发布说明', acceptance: ['列出入口与限制'], inScope: ['docs/release-notes.md'], tokens: 60_000 }),
    },
    {
      taskId: 'PT7', featureId: 'PF-ui', title: '回归测试', dependsOn: ['PT3'],
      contract: taskContract({ objective: '补齐导出交互的端到端测试', acceptance: ['异常路径全绿'], inScope: ['tests/export/'], tokens: 100_000 }),
    },
  ]
  return { goal: '导出功能', runParams: {}, features, tasks }
}

function patchV3(baseRev: number): PlanPatch {
  return {
    planId: PLAN_ID,
    baseRev,
    reason: 'T4 停滞 3 轮 · 拆成 T4a、T4b',
    ops: [
      {
        op: 'add',
        tasks: [
          {
            taskId: 'T4a',
            featureId: 'F-ui',
            title: '按钮',
            dependsOn: [],
            contract: taskContract({
              objective: '列表右上角导出按钮与触发入口',
              acceptance: ['点击弹出导出对话框'],
              inScope: ['web/src/export/button.tsx'],
              tokens: 120_000,
              size: 'S',
            }),
          },
          {
            taskId: 'T4b',
            featureId: 'F-ui',
            title: '设置项',
            dependsOn: ['T4a'],
            contract: taskContract({
              objective: '导出格式与筛选范围设置项',
              acceptance: ['默认勾选仅导出当前筛选'],
              inScope: ['web/src/export/options.tsx'],
              tokens: 120_000,
              size: 'S',
            }),
          },
        ],
      },
      { op: 'reorder', taskId: 'T6', dependsOn: ['T2', 'T4b'] },
      { op: 'cancel', taskIds: ['T4'], reason: '拆分为 T4a 按钮与 T4b 设置项' },
    ],
  }
}

const DECISION_CURSOR_PROPOSED = `# 提案：导出分页用 cursor

状态：proposed
日期：2026-12-10
类别：architecture

## 问题

导出大表超过 10 万行时，offset 分页在写入并发下会出现重复行或漏行，且深翻页耗时急剧上升。

## 方案

后端 export API 统一采用基于主键的 cursor 分页流式读取，单批 5000 行。

## 不变量影响

不改产品不变量。

## 考虑过的替代方案

**offset + limit。** 深翻页性能差，并发写入会漂移。

## 验收标准

- [A1] 10 万行导出无重复、无漏行

## 风险

调用方不能跳页，只适合顺序导出。
`

const DECISION_CURSOR_IMPLEMENTED = `# 决定：导出分页用 cursor

状态：implemented
日期：2026-12-10
类别：architecture

## 问题

导出大表超过 10 万行时，offset 分页在写入并发下会出现重复行或漏行。

## 决定

后端 export API 采用基于主键的 cursor 分页流式读取，单批 5000 行。

## 不变量影响

不改产品不变量。

## 考虑过的替代方案

**offset + limit。** 深翻页性能差，并发写入会漂移。

## 后果

大文件导出稳定且内存占用恒定。

## 测试

- [A1] 10 万行导出单测通过
`

const DECISION_ORDER_PROPOSED = `# 提案：schema.ts 冲突按排序处理：按钮等 API 合并后再改

状态：proposed
日期：2026-12-10
类别：process

## 问题

「导出 API」与「导出按钮」两个主题同时触及 src/store/schema.ts，并发修改会产生合并冲突。

## 方案

采用排序策略：按钮主题暂停，等「导出 API」合入 main 后再继续，不新建集成会话。

## 不变量影响

不改产品不变量。

## 考虑过的替代方案

**新建集成任务。** 额外消耗一个上下文窗口，变更面不大时成本偏高。

## 验收标准

- [A1] 调度器加依赖 T2 → T4，无并发写冲突

## 风险

T4 总耗时延后至 T2 合并完成。
`

const DECISION_ORDER_IMPLEMENTED = `# 决定：schema.ts 冲突按排序处理：按钮等 API 合并后再改

状态：implemented
日期：2026-12-10
类别：process

## 问题

「导出 API」与「导出按钮」同时触及 src/store/schema.ts。

## 决定

调度器已加依赖 T2 → T4，导出按钮等导出 API 合并后再继续。

## 不变量影响

不改产品不变量。

## 考虑过的替代方案

**新建集成任务。** 额外增加会话上下文成本。

## 后果

避免合并冲突，保持主题写集合清晰。

## 测试

- [A1] 收件箱裁决记录与调度依赖一致
`

function demoParam(name: string): string | null {
  return typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name)
}

/**
 * 各设计稿画板画的是不同时刻的同一项目（文档版本、条目先后不同），一套种子无法同时对上。
 * `&scene=<visual 目标 id>`（写在 visual/targets.mjs 该目标的 query 里）让种子按那块画板取场景；
 * 缺省为 null，即现在这套全量数据。场景之间只能差在事件（时间、版本、条目），不能差在组件或核心行为。
 */
export function designScene(): string | null {
  return demoParam('scene')
}

export function createDesignCore(stream: SimulatedEventStream): LiveCore {
  // 运行总览画板画的是 19:24 这一刻：计划待确认已处理、高敏感合并还没出现、通知只积了 6 条。
  // 场景只改事件（跳过哪条、条目的时间与文案），组件与行为不变。
  const mainOverview = designScene() === 'main-overview'
  const isTopicsScene = designScene() === 'topics'
  // e2e 用来演「审批请求已被宿主撤掉」：仍显示审批条目，但宿主里没有这条挂起请求。
  const approvalGone = demoParam('approvalGone') === '1'
  const studioScene = designScene() === 'studio'
  const ports = createMemoryPorts(atLocal(18, 0))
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
      maxActiveTopics: 3,
      blackoutWindows: [{ from: '09:00', to: '12:00' }],
      utcOffsetMinutes: DEFAULT_RUN_PARAMS.utcOffsetMinutes,
      deadlines: DEFAULT_RUN_PARAMS.deadlines,
      rotation: DEFAULT_RUN_PARAMS.rotation,
      safetyMarginTokens: 20_000,
    },
    newAssignmentId: () => `A${++assignmentSeq}`,
    newMsgId: () => `M${++messageSeq}`,
    newInboxItemId,
    deferMerge: true,
  })
  // 设计稿的 T4 合并待定：跨主题冲突进收件箱（kind = conflict），再以一次模拟的合并冲突把任务置为 blocked。
  const mergeHost = new MemoryMergeHost()
  const mergeFlow = createMergeFlow({ projectId: PROJECT_ID, ports, store, mergeHost, newInboxItemId })
  const sessionObserver = createSessionObserver({ projectId: PROJECT_ID, ports })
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

  let threadSeq = 0
  let commentSeq = 0
  let suggestionSeq = 0
  let assetSeq = 0
  const readWorkItems = async (): Promise<WorkItemProjection> => projectWorkItems(
    EMPTY_WORK_ITEMS,
    await ports.events.read(),
  )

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

  ports.publisher.subscribe((_projectId, event) => {
    if (event.type === 'event') stream.emit(event)
  })

  const updateSession = (
    sessionId: string,
    patch: {
      readonly running?: boolean
      readonly totalTokens?: number
      readonly contextTokens?: number
      readonly contextWindow?: number
      readonly lastEventAt?: IsoTime
      readonly pendingApprovalSince?: IsoTime | null
    },
  ): void => {
    const session = ports.sessions.sessions.get(sessionId)
    if (session === undefined) throw new Error(`design 种子会话不存在：${sessionId}`)
    ports.sessions.sessions.set(sessionId, { ...session, ...patch })
  }

  const linkWorkItem = async (taskId: string, workItem: WorkItem): Promise<void> => {
    const snap = await store.snapshot()
    if (!snap.tasks.has(taskId)) throw new Error(`design 种子任务不存在：${taskId}`)
    const now = ports.clock.now()
    // plan-projection.ts 会在 workitem.created 时自动绑定 task.workItemId，不增加 plan.rev。
    const created = await ports.events.append([{
      at: now,
      projectId: PROJECT_ID,
      type: 'workitem.created',
      actor: 'topic',
      payload: { item: workItem },
    }])
    for (const event of created) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  /** 收件箱事件：设计稿的条目文案走真实事件，不在组件里写死。 */
  const appendInboxItem = async (item: InboxItem, actor: 'plugin' | 'watchdog'): Promise<void> => {
    const written = await ports.events.append([{
      at: ports.clock.now(),
      projectId: PROJECT_ID,
      type: 'inbox.item_added',
      actor,
      payload: { item },
    }])
    for (const event of written) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  /** 关闭条目：核心自动生成的同事项条目（resolution = open），或设计稿条目的处理结果。 */
  const closeInboxItem = async (itemId: InboxItemId, resolution = 'open'): Promise<void> => {
    const written = await ports.events.append([{
      at: ports.clock.now(),
      projectId: PROJECT_ID,
      type: 'inbox.item_resolved',
      actor: 'user',
      payload: { itemId, resolution },
    }])
    for (const event of written) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const appendPolicy = async (policy: Policy, bumpPlanRev = true): Promise<void> => {
    const plan = (await store.snapshot()).plans.get(PLAN_ID)
    if (plan === undefined) throw new Error(`design 种子计划不存在：${PLAN_ID}`)
    const written = await ports.events.append([{
      at: ports.clock.now(),
      projectId: PROJECT_ID,
      type: 'plan.policy_changed',
      actor: 'master',
      payload: {
        planId: PLAN_ID,
        rev: bumpPlanRev ? plan.rev + 1 : plan.rev,
        policiesRev: plan.policiesRev + 1,
        added: policy,
        removedPolicyId: null,
      },
    }])
    for (const event of written) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  /** 记一条计划提案（只为活动流留痕，不建立计划对象；plan.proposed 在投影里无变化）。 */
  const appendPlanProposal = async (planId: PlanId, goal: string): Promise<void> => {
    const written = await ports.events.append([{
      at: ports.clock.now(),
      projectId: PROJECT_ID,
      type: 'plan.proposed',
      actor: 'master',
      payload: { planId, goal, autonomy: 'auto-low', approval: 'auto' },
    }])
    for (const event of written) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  /** runSeed 各阶段共享的派发结果（RoundReport.dispatched 的条目）。 */
  type SeedDispatch = { readonly taskId: string; readonly topicId: string; readonly sessionId: string }
  /** T5 的宿主审批请求：19:13 交给宿主，19:24 的收件箱条目复用同一个请求。 */
  type SeedApproval = { readonly approvalRequestId: string; readonly approvalCommand: string }

  const inboxAction = (actionId: string, label: string, primary = false): InboxAction => ({ actionId, label, primary })
  const inboxItemDraft = (input: Omit<InboxItem, 'resolvedAt' | 'msgId'>): InboxItem => ({
    ...input,
    msgId: null,
    resolvedAt: null,
  })

  const seedProjectSetup = async (): Promise<void> => {
    if (!mainOverview) {
      // 17:00–17:35 项目默认的历史调整：项目记忆「变更记录」9 条 = 这 8 条 + 18:00 的最终值。
      // 只改事件历史，最终值仍是设计稿的 Settings 值，计划页/甘特不受影响。
      ports.clock.set(atLocal(17, 0))
      await runParams.setProjectDefaults({ maxActiveTopics: 2 })
      ports.clock.set(atLocal(17, 5))
      await runParams.setProjectDefaults({ maxActiveTopics: 3 })
      ports.clock.set(atLocal(17, 10))
      await runParams.setProjectDefaults({ watchdogTickSeconds: 90 })
      ports.clock.set(atLocal(17, 15))
      await runParams.setProjectDefaults({ watchdogTickSeconds: 120 })
      ports.clock.set(atLocal(17, 20))
      await runParams.setProjectDefaults({ watchdogTickSeconds: 60 })
      ports.clock.set(atLocal(17, 25))
      await runParams.setProjectDefaults({ autonomy: 'auto' })
      ports.clock.set(atLocal(17, 30))
      await runParams.setProjectDefaults({ autonomy: 'manual' })
      ports.clock.set(atLocal(17, 35))
      await runParams.setProjectDefaults({ budgets: { ...DEFAULT_RUN_PARAMS.budgets, maxReplans: 3 } })
    }

    // 17:30（默认 18:00）项目级运行参数默认（Settings 设计稿）
    ports.clock.set(mainOverview ? atLocal(17, 30) : atLocal(18, 0))
    await runParams.setProjectDefaults({
      maxActiveTopics: 3,
      featureBindsTopic: true,
      blackoutWindows: [{ from: '09:00', to: '12:00' }],
      subagentModel: 'deepseek-flash',
      router: { model: 'deepseek-flash', effort: 'low' },
      autonomy: 'auto-low',
      lowRiskSelfMerge: true,
      budgets: { ...DEFAULT_RUN_PARAMS.budgets, tokens: 1_200_000, wallClockMinutes: 360, maxReplans: 5 },
    })

    // 17:40 / 17:45（默认 18:05 / 18:10）工作室未绑定输入资料
    ports.clock.set(mainOverview ? atLocal(17, 40) : atLocal(18, 5))
    await studioCommands.addAsset({
      role: 'input',
      source: 'link',
      title: 'RFC 4180 CSV 规范',
      location: 'https://www.rfc-editor.org/rfc/rfc4180',
      sessionId: null,
      taskId: null,
    })
    ports.clock.set(mainOverview ? atLocal(17, 45) : atLocal(18, 10))
    await studioCommands.addAsset({
      role: 'input',
      source: 'upload',
      title: '竞品导出流程.png',
      location: 'uploads/竞品导出流程.png',
      sessionId: null,
      taskId: null,
    })
  }

  const seedTopicsScene = async (): Promise<void> => {
    // 18:24 Topics 场景：补齐计划外空闲主题「网站结构讨论」、排队主题「测试补全」与 3 个已归档主题
    if (isTopicsScene) {
      ports.clock.set(atLocal(18, 24))
      const siteSessionId = await ports.sessions.createTopicSession({ topicId: 'topic-site-structure', title: '网站结构讨论', seed: '网站结构讨论主题会话' })
      updateSession(siteSessionId, { running: false, totalTokens: 77_000, contextTokens: 77_000, contextWindow: 350_000, lastEventAt: atLocal(18, 24) })
      topics.seed({
        topicId: 'topic-site-structure',
        title: '网站结构讨论',
        scope: '计划外临时需求',
        ownedPaths: [],
        aliases: [],
        sessionId: siteSessionId,
        archived: false,
      })
      topics.seed({
        topicId: TOPIC_TEST_ID,
        title: '测试补全',
        scope: '测试补全',
        ownedPaths: ['tests/export/'],
        aliases: [],
        sessionId: null,
        archived: false,
      })
      for (const [id, title] of [
        ['topic-archive-1', '登录态重构'],
        ['topic-archive-2', '列表筛选器'],
        ['topic-archive-3', '暗色主题适配'],
      ] as const) {
        topics.seed({
          topicId: id,
          title,
          scope: title,
          ownedPaths: [],
          aliases: [],
          sessionId: null,
          archived: true,
        })
      }
      const idleEvents = await ports.events.append([
        {
          at: atLocal(18, 24),
          projectId: PROJECT_ID,
          type: 'session.observed',
          actor: 'watchdog',
          payload: { sessionId: siteSessionId, running: false, pendingApprovalSince: null, lastEventAt: atLocal(18, 24) },
        },
        {
          at: atLocal(18, 24),
          projectId: PROJECT_ID,
          type: 'message.posted',
          actor: 'topic',
          payload: {
            message: {
              msgId: `M${++messageSeq}`,
              from: { role: 'topic', topicId: 'topic-site-structure', sessionId: siteSessionId },
              to: { role: 'master' },
              kind: 'progress',
              taskId: null,
              planRev: null,
              priority: 'normal',
              needsReply: false,
              body: '计划外的临时需求，等待下一轮讨论',
              refs: [],
              dedupeKey: null,
              createdAt: atLocal(18, 24),
            },
          },
        },
      ])
      for (const event of idleEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
    }
  }

  const seedPlanSetup = async (planStart: IsoTime): Promise<SessionId> => {
    // 17:58（默认 18:30）预置 3 个设计稿主题并导入批准「导出功能」计划 v1，写入初始规则 r1
    ports.clock.set(planStart)
    const uiSessionId = await ports.sessions.createTopicSession({ topicId: TOPIC_UI_ID, title: '导出按钮', seed: '导出按钮主题会话' })
    const docSessionId = await ports.sessions.createTopicSession({ topicId: TOPIC_DOC_ID, title: '导出文档', seed: '导出文档主题会话' })
    topics.seed({
      topicId: TOPIC_API_ID,
      title: '导出 API',
      scope: '后端 export API',
      ownedPaths: ['src/domains/export/', 'src/store/schema.ts'],
      aliases: [],
      sessionId: null,
      archived: false,
    })
    topics.seed({
      topicId: TOPIC_UI_ID,
      title: '导出按钮',
      scope: '前端导出',
      ownedPaths: ['web/src/export/'],
      aliases: [],
      sessionId: uiSessionId,
      archived: false,
    })
    topics.seed({
      topicId: TOPIC_DOC_ID,
      title: '导出文档',
      scope: '文档',
      ownedPaths: ['docs/export.md', 'docs/diagrams/export-flow.mmd', 'design/export-dialog.excalidraw'],
      aliases: [],
      sessionId: docSessionId,
      archived: false,
    })

    const imported = await handleCoworkPlan(store, MASTER, {
      action: 'import',
      draft: designDraft(studioScene, isTopicsScene, mainOverview),
      sourceRef: 'design/export-plan.md',
    })
    if (!imported.ok || imported.planId === null) throw new Error(`design 种子导入失败：${imported.summary}`)
    const approved = await handleCoworkPlan(store, MASTER, {
      action: 'approve',
      planId: imported.planId,
      rev: imported.rev ?? 1,
    })
    if (approved.status !== 'active') throw new Error(`design 种子批准失败：${approved.summary}`)
    await appendPolicy({
      policyId: 'r1',
      text: '每个 PR 合并前跑 npm run check',
      enforcedBy: null,
      createdAt: ports.clock.now(),
      check: { kind: 'require_before', trigger: 'gh pr merge', required: 'npm run check' },
    }, false)
    return docSessionId
  }

  const seedOverviewHistory = async (): Promise<void> => {
    if (mainOverview) {
      // 18:01 画板的通知里还有一条更早的历史：一条已取消的计划（不在主计划视图里）。
      ports.clock.set(atLocal(18, 1))
      const history = await store.importPlan({
        draft: {
          goal: '导出 API 历史',
          autonomy: 'auto-low',
          features: [{
            featureId: 'F-api-history',
            title: '导出 API 历史',
            dependsOn: [],
            topicId: TOPIC_API_ID,
            ownedScope: ['src/domains/export/history.ts'],
          }],
          tasks: [{
            taskId: HISTORY_TASK_ID,
            featureId: 'F-api-history',
            title: '历史合并',
            dependsOn: [],
            contract: taskContract({
              objective: '记录导出 API 的历史合并',
              acceptance: ['历史合并只留通知'],
              inScope: ['src/domains/export/history.ts'],
              tokens: 1_000,
              size: 'S',
              minutes: 1,
              reviewPolicy: 'none',
            }),
          }],
        },
        sourceRef: 'design/main-overview-history.md',
        planId: HISTORY_PLAN_ID,
      })
      if (history.planId === null) {
        throw new Error(`运行总览历史计划导入失败：${history.issues.map((issue) => issue.message).join('; ')}`)
      }
      const cancelled = await ports.events.append([{
        at: atLocal(18, 1),
        projectId: PROJECT_ID,
        type: 'plan.status_changed',
        actor: 'master',
        payload: { planId: HISTORY_PLAN_ID, rev: 1, from: 'draft', to: 'cancelled', reason: '历史计划，只留合并通知' },
      }])
      for (const event of cancelled) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
    }
  }

  const seedDispatchT1 = async (t1Start: IsoTime): Promise<SeedDispatch> => {
    // 18:02（默认 18:31）派发 T1（后端 export API：无会话 → rotate 第 1 次）；其余主题暂忙，稍后开工
    ports.clock.set(t1Start)
    topics.runtimeOverrides.set(TOPIC_UI_ID, { running: true })
    topics.runtimeOverrides.set(TOPIC_DOC_ID, { running: true })
    const round1 = await orchestrator.runRound()
    const t1 = round1.dispatched.find((d) => d.taskId === 'T1')
    if (t1 === undefined) throw new Error('design 未派发 T1')
    updateSession(t1.sessionId, { running: true, lastEventAt: t1Start })
    return t1
  }

  const seedDispatchT4 = async (t4Start: IsoTime): Promise<SeedDispatch> => {
    // 18:24（默认 18:35）派发 T4（前端导出）并上报进度进入 running
    ports.clock.set(t4Start)
    topics.runtimeOverrides.delete(TOPIC_UI_ID)
    const roundT4 = await orchestrator.runRound()
    const t4 = roundT4.dispatched.find((d) => d.taskId === 'T4')
    if (t4 === undefined) throw new Error('design 未派发 T4')
    updateSession(t4.sessionId, { running: true, totalTokens: 40_000, contextTokens: 40_000, contextWindow: 350_000, lastEventAt: t4Start })
    await orchestrator.taskReport(
      { topicId: t4.topicId, sessionId: t4.sessionId },
      { kind: 'progress', taskId: 'T4', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '实现列表右上角导出按钮与格式弹窗' },
    )
    return t4
  }

  const seedDispatchT5 = async (docSessionId: SessionId): Promise<SeedDispatch> => {
    // 18:40 派发 T5（文档，44 分用时起点）并上报进度进入 running；同时留一条后续计划的提案
    ports.clock.set(atLocal(18, 40))
    await appendPlanProposal('plan-export-next', '导出 API 后续迭代')
    topics.runtimeOverrides.delete(TOPIC_DOC_ID)
    const roundT5 = await orchestrator.runRound()
    const t5 = roundT5.dispatched.find((d) => d.taskId === 'T5')
    if (t5 === undefined) throw new Error('design 18:40 未派发 T5')
    updateSession(t5.sessionId, { running: true, totalTokens: 64_000, contextTokens: 63_000, contextWindow: 350_000, lastEventAt: atLocal(18, 40) })
    await orchestrator.taskReport(
      { topicId: t5.topicId, sessionId: t5.sessionId },
      { kind: 'progress', taskId: 'T5', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '开工撰写导出功能使用说明' },
    )
    if (isTopicsScene) {
      await orchestrator.taskReport(
        { topicId: t5.topicId, sessionId: t5.sessionId },
        { kind: 'progress', taskId: 'T5', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '补充 CSV / JSON 格式说明' },
      )
      await orchestrator.taskReport(
        { topicId: t5.topicId, sessionId: t5.sessionId },
        { kind: 'progress', taskId: 'T5', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '补充大文件导出流程' },
      )
      // 18:44 T5 提问并由用户回答（Topics 设计稿右侧收件箱已处理条目）
      ports.clock.set(atLocal(18, 44))
      await appendInboxItem({
        itemId: 'I-doc-q',
        kind: 'question',
        priority: 'normal',
        title: '问：文档放 docs/ 还是 README？',
        body: '问：文档放 docs/ 还是 README？',
        planId: PLAN_ID,
        taskId: 'T5',
        msgId: null,
        sessionId: docSessionId,
        actions: [{ actionId: 'answer', label: '回复', primary: true }],
        createdAt: atLocal(18, 44),
        resolvedAt: null,
      }, 'plugin')
      await resolver.resolve({ itemId: 'I-doc-q', actionId: 'answer', note: '放 docs/export.md' })
    }
    return t5
  }

  const seedT4Progress = async (t4: SeedDispatch): Promise<void> => {
    // 18:47 T4 进度：上下文到 31%（列表设计稿）
    ports.clock.set(atLocal(18, 47))
    updateSession(t4.sessionId, { running: true, totalTokens: 110_000, contextTokens: 108_500, contextWindow: 350_000, lastEventAt: atLocal(18, 47) })
    await orchestrator.taskReport(
      { topicId: t4.topicId, sessionId: t4.sessionId },
      { kind: 'progress', taskId: 'T4', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '对接导出对话框筛选选项' },
    )
  }

  const seedT5Asset = async (t5: SeedDispatch): Promise<void> => {
    // 18:50 T5 产出示例 HTML 到工作室
    ports.clock.set(atLocal(18, 50))
    await studioCommands.addAsset({
      role: 'output',
      source: 'file',
      title: '导出示例页',
      location: 'out/demo/export-demo.html',
      sessionId: t5.sessionId,
      taskId: 'T5',
    })
  }

  const seedT1Done = async (t1: SeedDispatch, t1Done: IsoTime): Promise<void> => {
    // 18:46（默认 18:52）T1 完成，导出 API 上下文触发 rotate（续 2）在 18:47 派发 T2；T5 会话 18:52 变为空闲
    ports.clock.set(t1Done)
    updateSession(t1.sessionId, { running: true, totalTokens: 120_000, lastEventAt: t1Done })
    await orchestrator.taskReport(
      { topicId: t1.topicId, sessionId: t1.sessionId },
      {
        kind: 'done',
        taskId: 'T1',
        planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev,
        body: 'schema 扩展完成并合入 main',
        handoff: {
          summary: '扩展导出任务与 cursor 分页 schema',
          head: 'a1c9e02',
          changedPaths: ['src/store/schema.ts'],
          commands: [{ command: 'npm run check', exitCode: 0 }],
          openQuestions: [],
          outputs: [],
        },
      },
    )
    if (studioScene) {
      // Studio.dc.html 18:52 重规划记录 v1 → v2（T3 并入 T2），以已应用提案落进 plans.proposals。
      const planAt1852 = (await store.snapshot()).plans.get(PLAN_ID)
      if (planAt1852 === undefined) throw new Error(`design 种子计划不存在：${PLAN_ID}`)
      const replan1852 = await patches.submitPatch({
        planId: PLAN_ID,
        baseRev: planAt1852.rev,
        reason: 'v1 → v2 · T3 并入 T2',
        ops: [
          { op: 'cancel', taskIds: ['T3'], reason: '并入 T2' },
          { op: 'updateContract', taskId: 'T6', contract: { risk: 'high' } },
        ],
      }, 'planner')
      if (replan1852.status !== 'proposed' || replan1852.proposalId === null) {
        throw new Error(`design studio 18:52 重规划未成为提案：${replan1852.status}`)
      }
      await patches.resolveProposal(replan1852.proposalId, 'apply', '')
    }
  }

  const seedT2Rotate = async (t2Start: IsoTime, t5: SeedDispatch): Promise<SeedDispatch> => {
    ports.clock.set(t2Start)
    topics.runtimeOverrides.set(TOPIC_API_ID, { contextTokens: 350_000, contextWindow: 350_000 })
    const round2 = await orchestrator.runRound()
    topics.runtimeOverrides.delete(TOPIC_API_ID)
    const t2 = round2.dispatched.find((d) => d.taskId === 'T2')
    if (t2 === undefined) throw new Error('design 第二轮未派发 T2')
    updateSession(t2.sessionId, { running: true, totalTokens: 0, contextTokens: 120_000, contextWindow: 350_000, lastEventAt: t2Start })
    ports.clock.set(atLocal(18, 52))
    updateSession(t5.sessionId, { running: false, lastEventAt: atLocal(18, 52) })
    // 设计稿甘特 T5：18:40 运行、18:52 起空闲未上报。会话观测是计划时间线 idle 区间的来源。
    await sessionObserver.observe()
    return t2
  }

  const seedDecisions = async (t2: SeedDispatch, t4: SeedDispatch): Promise<void> => {
    // 19:02 决策 D1（导出分页用 cursor）+ T2/T4 进度 + 看门狗首次询问 T5（silent_idle）
    ports.clock.set(atLocal(19, 2))
    const d1 = await decisions.propose({
      title: '导出分页用 cursor',
      class: 'architecture',
      body: DECISION_CURSOR_PROPOSED,
      planId: PLAN_ID,
      ...(studioScene ? { taskId: 'T2' } : {}),
    })
    if (d1.ok && d1.decisionId !== null) {
      await decisions.resolve({ decisionId: d1.decisionId, status: 'implemented', body: DECISION_CURSOR_IMPLEMENTED })
    }
    updateSession(t2.sessionId, { running: true, totalTokens: 200_000, contextTokens: 140_000, contextWindow: 350_000, lastEventAt: atLocal(19, 2) })
    updateSession(t4.sessionId, { running: true, lastEventAt: atLocal(19, 2) })
    await orchestrator.taskReport(
      { topicId: t2.topicId, sessionId: t2.sessionId },
      { kind: 'progress', taskId: 'T2', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: 'export API 分页改用 cursor，流式输出通过单测' },
    )
    await orchestrator.taskReport(
      { topicId: t4.topicId, sessionId: t4.sessionId },
      { kind: 'progress', taskId: 'T4', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '对接导出对话框筛选选项' },
    )
    await reconciler.reconcile({ dryRun: false })
  }

  const seedPolicyR2 = async (): Promise<void> => {
    // 19:04 用户插话「以后子代理除了 reviewer 只用 deepseek-flash。」，master 措辞成规则 r2
    // （锁定子代理模型），计划版本升至 v2。核心的 interject 用原话直接当规则文本，这里按设计稿
    // 分别记录 master 措辞后的规则与用户原话，两条事件仍走同一个投影。
    ports.clock.set(atLocal(19, 4))
    const planAtR2 = (await store.snapshot()).plans.get(PLAN_ID)
    if (planAtR2 === undefined) throw new Error(`design 种子计划不存在：${PLAN_ID}`)
    const r2At = ports.clock.now()
    const policyR2: Policy = {
      policyId: 'r2',
      text: '派生子代理时，除 reviewer 外只用 deepseek-flash',
      enforcedBy: 'subagentModel',
      createdAt: r2At,
    }
    const interjectionR2: Interjection = {
      interjectionId: `J${++interjectionSeq}`,
      planId: PLAN_ID,
      kind: 'policy',
      text: '以后子代理除了 reviewer 只用 deepseek-flash。',
      taskId: null,
      effect: { kind: 'policy_added', policyId: policyR2.policyId },
      createdAt: r2At,
      sessionId: MASTER.sessionId,
    }
    const r2Events = await ports.events.append([
      {
        at: r2At,
        projectId: PROJECT_ID,
        type: 'plan.policy_changed',
        actor: 'master',
        payload: {
          planId: PLAN_ID,
          rev: planAtR2.rev + 1,
          policiesRev: planAtR2.policiesRev + 1,
          added: policyR2,
          removedPolicyId: null,
        },
      },
      {
        at: r2At,
        projectId: PROJECT_ID,
        type: 'interjection.classified',
        actor: 'master',
        payload: { interjection: interjectionR2 },
      },
    ])
    for (const event of r2Events) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const seedConventions = async (): Promise<void> => {
    // 19:10 项目约定 4 条（项目记忆「约定与所有权」的计数与设计稿一致）
    ports.clock.set(atLocal(19, 10))
    await memoryCommands.addConvention({
      text: 'schema.ts 归后端主题，前端只读',
      paths: ['src/store/schema.ts'],
      topicId: TOPIC_API_ID,
    })
    await memoryCommands.addConvention({
      text: '导出文档放 docs/export.md',
      paths: ['docs/export.md'],
      topicId: TOPIC_DOC_ID,
    })
    await memoryCommands.addConvention({
      text: '导出按钮的样式改动先对设计稿',
      paths: ['web/src/export/'],
      topicId: TOPIC_UI_ID,
    })
    await memoryCommands.addConvention({ text: '计划补丁先提案，批准后再应用', paths: [] })
  }

  const seedWorkItemDocs = async (t2: SeedDispatch, t4: SeedDispatch): Promise<{ itemNow: IsoTime; isEditScene: boolean }> => {
    // 19:12 看门狗复查（T5 询问 10 分钟无回应 → suspect 进收件箱，12 分钟前）+ 创建 3 个工作项及批注建议
    ports.clock.set(atLocal(19, 12))
    updateSession(t2.sessionId, { running: true, totalTokens: 280_000, contextTokens: 150_000, contextWindow: 350_000, lastEventAt: atLocal(19, 12) })
    updateSession(t4.sessionId, { running: true, lastEventAt: atLocal(19, 12) })
    await orchestrator.taskReport(
      { topicId: t2.topicId, sessionId: t2.sessionId },
      { kind: 'progress', taskId: 'T2', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '流式导出接口完成，进入代码评审' },
    )
    await orchestrator.taskReport(
      { topicId: t4.topicId, sessionId: t4.sessionId },
      { kind: 'progress', taskId: 'T4', planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev, body: '发现与导出 API 写集合重叠' },
    )
    await reconciler.reconcile({ dryRun: false })
    const itemNow = ports.clock.now()
    const w1At = studioScene ? atLocal(18, 3) : itemNow
    const w2At = studioScene ? atLocal(18, 2) : itemNow
    const w3At = studioScene ? atLocal(18, 1) : itemNow
    const isEditScene = designScene() === 'work-item-edit'
    const w1Text = isEditScene ? W1_EDIT_DOC : W1_DOC
    await linkWorkItem('T5', {
      workItemId: W1_ID,
      planId: PLAN_ID,
      taskId: 'T5',
      title: isEditScene ? '导出功能使用说明' : '导出文档',
      path: 'docs/export.md',
      kind: 'markdown',
      text: w1Text,
      revision: 1,
      createdAt: w1At,
      updatedAt: w1At,
    })
    // 设计稿的状态行是 r14：正文不变，只把修订号推到 14，后面批注的锚点按这个版本记。
    if (studioScene) ports.clock.set(w1At)
    for (let revision = 2; revision <= 14; revision++) {
      await workItems.revise({
        workItemId: W1_ID,
        baseRevision: revision - 1,
        text: revision % 2 === 0 ? `${w1Text}\n` : w1Text,
        source: 'user',
      })
    }
    if (studioScene) ports.clock.set(itemNow)
    await linkWorkItem('T2', {
      workItemId: W2_ID,
      planId: PLAN_ID,
      taskId: 'T2',
      title: '导出流程图',
      path: 'docs/diagrams/export-flow.mmd',
      kind: 'diagram',
      text: W2_DIAGRAM_REVISIONS[0],
      revision: 1,
      createdAt: w2At,
      updatedAt: w2At,
    })
    if (studioScene) ports.clock.set(w2At)
    for (let rev = 2; rev <= W2_REVISION; rev++) {
      await workItems.revise({
        workItemId: W2_ID,
        baseRevision: rev - 1,
        text: W2_DIAGRAM_REVISIONS[rev - 1]!,
        source: 'user',
      })
    }
    if (studioScene) ports.clock.set(itemNow)
    await linkWorkItem('T4', {
      workItemId: W3_ID,
      planId: PLAN_ID,
      taskId: 'T4',
      title: '导出对话框草图',
      path: 'design/export-dialog.excalidraw',
      kind: 'canvas',
      text: W3_CANVAS,
      revision: 1,
      createdAt: w3At,
      updatedAt: w3At,
    })
    if (studioScene) {
      await linkWorkItem('T1', {
        workItemId: 'W4',
        planId: PLAN_ID,
        taskId: 'T1',
        title: 'schema 扩展说明',
        path: 'docs/schema-migration.md',
        kind: 'markdown',
        text: '# schema 扩展说明\n\n为导出任务与分页游标新增存储字段，兼容既有数据。\n',
        revision: 1,
        createdAt: atLocal(18, 0),
        updatedAt: atLocal(18, 0),
      })
    }
    return { itemNow, isEditScene }
  }

  const seedW1Annotations = async (itemNow: IsoTime, isEditScene: boolean): Promise<void> => {
    // W1 批注 + 回复 + 建议
    if (isEditScene) {
      const bomAt = W1_EDIT_DOC.indexOf(W1_QUOTE_BOM)
      const mailAt = W1_EDIT_DOC.indexOf(W1_QUOTE_MAIL)
      const resolvedAt = W1_EDIT_DOC.indexOf('超过 10 万行时分批导出')
      const { threadId: doneThread } = await workItems.addAnnotation({
        workItemId: W1_ID,
        anchor: anchorFromRange(W1_EDIT_DOC, resolvedAt, resolvedAt + '超过 10 万行时分批导出'.length, 14),
        body: '补一下大文件分批导出的提示。',
        author: 'user',
      })
      await workItems.resolveThread({ threadId: doneThread, resolved: true })
      ports.clock.set(atLocal(19, 28))
      await workItems.propose({
        workItemId: W1_ID,
        anchor: anchorFromRange(W1_EDIT_DOC, mailAt, mailAt + W1_QUOTE_MAIL.length, 14),
        replacement: '站内通知',
        author: 'topic',
        threadId: null,
        rationale: '「邮件」改为「站内通知」：通知方式按产品规范统一。',
      })
      ports.clock.set(atLocal(19, 30))
      const { threadId: w1Thread } = await workItems.addAnnotation({
        workItemId: W1_ID,
        anchor: anchorFromRange(W1_EDIT_DOC, bomAt, bomAt + W1_QUOTE_BOM.length, 14),
        body: '为什么要带 BOM？在表格下补一句说明。',
        author: 'user',
      })
      ports.clock.set(atLocal(19, 31))
      await workItems.reply({
        threadId: w1Thread,
        body: 'Excel 打开中文 CSV 需要 BOM，否则会乱码。我在表格下加一句，正在修改。',
        author: 'topic',
      })
      ports.clock.set(itemNow)
    } else {
      // 默认场景（WorkItemSidebar）：一条批注，两处建议（新增 BOM 说明、邮件改站内通知）。
      const bomAt = W1_DOC.indexOf(W1_QUOTE_BOM)
      const mailAt = W1_DOC.indexOf(W1_QUOTE_MAIL)
      const tableTailAt = W1_DOC.indexOf(W1_QUOTE_TABLE_TAIL)
      const { threadId: w1Thread } = await workItems.addAnnotation({
        workItemId: W1_ID,
        anchor: anchorFromRange(W1_DOC, bomAt, bomAt + W1_QUOTE_BOM.length, 14),
        body: '为什么要带 BOM？补一句说明。',
        author: 'user',
      })
      await workItems.reply({
        threadId: w1Thread,
        body: '已补充，见表格下方建议。',
        author: 'topic',
      })
      await workItems.propose({
        workItemId: W1_ID,
        anchor: anchorFromRange(W1_DOC, tableTailAt, tableTailAt + W1_QUOTE_TABLE_TAIL.length, 14),
        replacement: `${W1_QUOTE_TABLE_TAIL}\n\n${BOM_NOTE}`,
        author: 'topic',
        threadId: w1Thread,
        rationale: '新增 BOM 说明',
      })
      await workItems.propose({
        workItemId: W1_ID,
        anchor: anchorFromRange(W1_DOC, mailAt, mailAt + W1_QUOTE_MAIL.length, 14),
        replacement: '站内通知',
        author: 'topic',
        threadId: w1Thread,
        rationale: '「邮件」改为「站内通知」',
      })
    }
  }

  const seedDiagramAnnotations = async (itemNow: IsoTime): Promise<void> => {
    // W2 图表节点批注 + 文字建议
    const diagSuggestAt = W2_DIAGRAM.indexOf(W2_SUGGEST_QUOTE)
    const diagSuggestion: Suggestion = {
      suggestionId: 'SG-design-diagram',
      workItemId: W2_ID,
      threadId: null,
      anchor: anchorFromRange(W2_DIAGRAM, diagSuggestAt, diagSuggestAt + W2_SUGGEST_QUOTE.length, W2_REVISION),
      replacement: 'D --> F[站内通知]\n  F --> G[完成]',
      author: 'topic',
      rationale: '新增「站内通知」节点和一条连线（源码第 6 行）。',
      status: 'open',
      createdAt: itemNow,
      resolvedAt: null,
    }
    const diagSugEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'suggestion.proposed',
      actor: 'topic',
      payload: { suggestion: diagSuggestion },
    }])
    for (const event of diagSugEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })

    const diagNodeAt = W2_DIAGRAM.indexOf('E[直接下载]')
    const diagThread: AnnotationThread = {
      threadId: 'TH-design-diagram',
      workItemId: W2_ID,
      anchor: anchorFromRange(W2_DIAGRAM, diagNodeAt, diagNodeAt + 'E[直接下载]'.length, W2_REVISION),
      element: { elementId: 'E', label: '节点 E · 直接下载', revision: W2_REVISION },
      anchorStatus: 'exact',
      comments: [{
        commentId: 'C-design-diagram',
        author: 'user',
        body: '直接下载也要有完成提示，不然用户不知道是否成功。',
        createdAt: itemNow,
      }],
      resolved: false,
      askedAt: null,
      askedSessionId: null,
      createdAt: itemNow,
    }
    const diagThreadEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'annotation.added',
      actor: 'user',
      payload: { thread: diagThread },
    }])
    for (const event of diagThreadEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
  }

  const seedCanvasAnnotations = async (itemNow: IsoTime): Promise<void> => {
    // W3 画布元素批注 + 按元素建议
    const canvasSuggestion: ElementSuggestion = {
      suggestionId: 'SG-design-canvas',
      workItemId: W3_ID,
      threadId: null,
      changes: [
        { elementId: 'btn-export', baseVersion: 1, element: { ...BTN_EXPORT, backgroundColor: '#175cd3' } },
        { elementId: 'btn-export-text', baseVersion: 1, element: { ...BTN_EXPORT_TEXT, strokeColor: '#ffffff' } },
      ],
      author: 'topic',
      rationale: '改了 2 个元素：「导出」按钮的文字和背景色。没有动你正在编辑的标题。',
      status: 'open',
      createdAt: itemNow,
      resolvedAt: null,
    }
    const canvasSugEvents = await ports.events.append([{
      at: itemNow,
      projectId: PROJECT_ID,
      type: 'suggestion.elements_proposed',
      actor: 'topic',
      payload: { suggestion: canvasSuggestion },
    }])
    for (const event of canvasSugEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })

    const canvasThread: AnnotationThread = {
      threadId: 'TH-design-canvas',
      workItemId: W3_ID,
      anchor: null,
      element: { elementId: 'filter-check', label: '元素 · 仅导出当前筛选', revision: 1 },
      anchorStatus: 'exact',
      comments: [{
        commentId: 'C-design-canvas',
        author: 'user',
        body: '这个选项默认勾上，避免误导出全部数据。',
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

  const seedApproval = async (t5: SeedDispatch): Promise<SeedApproval> => {
    // 19:13 T5 的会话在 19:10 挂到宿主审批上（设计稿「审批挂起 14 分」）；状态仍是 19:12 判定的 suspect。
    // 审批请求只在这里交给宿主一次；会话观测事件和 19:24 的收件箱条目都读这同一个挂起请求。
    ports.clock.set(atLocal(19, 13))
    const approvalRequestId = 'approval-design-doc'
    const approvalCommand = isTopicsScene
      ? 'node scripts/export-sample.mjs --out ~/Desktop/export-demo'
      : 'python tools/export_docs.py --write docs/export.md'
    if (!approvalGone) {
      ports.sessions.approvalSignal({
        kind: 'asked',
        sessionId: t5.sessionId,
        requestId: approvalRequestId,
        at: atLocal(19, 10),
        tool: 'bash',
        command: approvalCommand,
      })
    }
    updateSession(t5.sessionId, { running: false, lastEventAt: atLocal(19, 13) })
    await sessionObserver.observe()
    return { approvalRequestId, approvalCommand }
  }

  const seedT4Merge = async (t4: SeedDispatch, t4Merge: IsoTime): Promise<void> => {
    // 19:14（默认 19:15）T4 交付并通过评审 → merge_ready；一次模拟合并冲突把它置为 blocked。
    // 收件箱的「跨主题冲突」条目由 19:24 的设计稿事件提供，这里不再生成第二条同事项条目。
    ports.clock.set(t4Merge)
    updateSession(t4.sessionId, { running: true, totalTokens: 110_000, lastEventAt: t4Merge })
    await orchestrator.taskReport(
      { topicId: t4.topicId, sessionId: t4.sessionId },
      {
        kind: 'done',
        taskId: 'T4',
        planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev,
        body: '导出按钮与格式弹窗完成，和导出 API 改动同一份 schema.ts',
        handoff: {
          summary: '导出按钮与格式选择对话框',
          head: 'conflict-t4',
          changedPaths: ['web/src/export/button.tsx'],
          commands: [{ command: 'npm run check', exitCode: 0 }],
          openQuestions: [],
          outputs: [],
        },
      },
    )
    if (!studioScene) {
      await orchestrator.recordReview('T4', 'pass', '评审通过，等导出 API 合并后再合')
      const t4Snapshot = await store.snapshot()
      const t4Task = t4Snapshot.tasks.get('T4')
      const t4Feature = t4Task === undefined ? undefined : t4Snapshot.features.get(t4Task.featureId)
      if (t4Task === undefined || t4Feature === undefined) throw new Error('design 19:15 T4 不在快照里')
      mergeHost.conflicts.set('conflict-t4', ['src/store/schema.ts'])
      const t4Blocked = await mergeFlow.merge({
        task: t4Task,
        feature: t4Feature,
        head: 'conflict-t4',
        changedPaths: ['web/src/export/button.tsx'],
        gates: [{ command: 'npm run check', exitCode: 0 }],
        requiredGates: [],
        review: { head: 'conflict-t4', verdict: 'pass' },
        otherFeatures: [],
        inFlight: [],
      })
      if (t4Blocked.status !== 'conflict') throw new Error(`design 19:15 T4 未被合并冲突置为 blocked：${t4Blocked.status}`)
    }
  }

  const seedOrderDecision = async (): Promise<void> => {
    // 19:21 决策 D2：schema.ts 冲突按排序处理（Studio.dc.html 画板只有 D1 一条决策记录）
    if (!studioScene) {
      ports.clock.set(atLocal(19, 21))
      const d2 = await decisions.propose({
        title: 'schema.ts 冲突按排序处理：按钮等 API 合并后再改',
        class: 'process',
        body: DECISION_ORDER_PROPOSED,
        planId: PLAN_ID,
      })
      if (d2.ok && d2.decisionId !== null) {
        await decisions.resolve({ decisionId: d2.decisionId, status: 'implemented', body: DECISION_ORDER_IMPLEMENTED })
      }

      // 19:22 规划器提交补丁 v3（拆 T4 为 T4a、T4b；因取消已开工任务，自动进入待批准收件箱）
      ports.clock.set(atLocal(19, 22))
      const planBeforePatch = (await store.snapshot()).plans.get(PLAN_ID)
      if (planBeforePatch === undefined) throw new Error(`design 种子计划不存在：${PLAN_ID}`)
      const patchRes = await patches.submitPatch(patchV3(planBeforePatch.rev), 'planner')
      if (patchRes.status !== 'proposed') {
        throw new Error(`design 补丁 v3 未成为提案：${patchRes.status} (${patchRes.issues.map((i) => i.message).join('; ')})`)
      }
    }
  }

  const seedT2Review = async (t2: SeedDispatch): Promise<void> => {
    // 19:23 T2 交付并通过独立评审 → merge_ready（合并中，1 分钟前，46% 上下文；Studio 画板时刻为 19:18）
    const t2ReviewAt = studioScene ? atLocal(19, 18) : atLocal(19, 23)
    ports.clock.set(t2ReviewAt)
    updateSession(t2.sessionId, { running: true, totalTokens: mainOverview ? 280_000 : 380_000, contextTokens: 161_000, contextWindow: 350_000, lastEventAt: t2ReviewAt })
    await orchestrator.taskReport(
      { topicId: t2.topicId, sessionId: t2.sessionId },
      {
        kind: 'done',
        taskId: 'T2',
        planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev,
        body: '评审通过，合并队列第 1 位',
        handoff: {
          summary: '实现 CSV / JSON 流式导出与 cursor 分页',
          head: 'b7e4c11',
          changedPaths: ['src/domains/export/csv.ts', 'src/store/schema.ts'],
          commands: [{ command: 'npm run check', exitCode: 0 }],
          openQuestions: [],
          outputs: [],
        },
      },
    )
    await orchestrator.recordReview('T2', 'pass', '评审通过，合并队列第 1 位')
  }

  const seedTopicsEvents = async (t2: SeedDispatch, t4: SeedDispatch): Promise<void> => {
    if (isTopicsScene) {
      const topicsEvents = await ports.events.append([
        {
          at: atLocal(19, 21),
          projectId: PROJECT_ID,
          type: 'session.observed',
          actor: 'watchdog',
          payload: { sessionId: t4.sessionId, running: true, pendingApprovalSince: null, lastEventAt: atLocal(19, 21) },
        },
        {
          at: atLocal(19, 21),
          projectId: PROJECT_ID,
          type: 'message.posted',
          actor: 'topic',
          payload: {
            message: {
              msgId: `M${++messageSeq}`,
              from: { role: 'topic', topicId: TOPIC_UI_ID, sessionId: t4.sessionId },
              to: { role: 'master' },
              kind: 'blocker',
              taskId: 'T4',
              planRev: (await store.snapshot()).plans.get(PLAN_ID)!.rev,
              priority: 'high',
              needsReply: true,
              body: '与「导出 API」写集合冲突，已暂停',
              refs: [],
              dedupeKey: null,
              createdAt: atLocal(19, 21),
            },
          },
        },
        {
          at: atLocal(19, 23),
          projectId: PROJECT_ID,
          type: 'session.observed',
          actor: 'watchdog',
          payload: { sessionId: t2.sessionId, running: true, pendingApprovalSince: null, lastEventAt: atLocal(19, 23) },
        },
      ])
      for (const event of topicsEvents) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
    }
  }

  const seedCloseSuperseded = async (): Promise<void> => {
    // 19:24 固定设计稿时刻。设计稿的收件箱条目文案（标题不带任务号、补丁叫「计划补丁 v3」）
    // 与核心自动生成的文案不同：先关闭两条自动生成的同事项历史条目，再按设计稿文案补收件箱事件。
    // 任务、提案、审批请求仍是前面种子产生的真实状态，按钮走现有 resolve。
    ports.clock.set(atLocal(19, 24))
    const superseded = [...(await store.snapshot()).inbox.values()].filter(
      (item) => item.resolvedAt === null && (item.kind === 'alert' || item.kind === 'replan'),
    )
    for (const item of superseded) await closeInboxItem(item.itemId)
  }

  const seedInboxPlanAndPatch = async (): Promise<void> => {
    // 运行总览画板里没有「计划待确认」：那条计划已经批准，收件箱只剩 4 项。
    if (!mainOverview) {
      const pendingPlan = await store.importPlan({
        draft: pendingDesignDraft(),
        sourceRef: 'design/inbox-plan.md',
        planId: 'plan-export-pending',
      })
      if (pendingPlan.planId === null) {
        throw new Error(`design 收件箱草稿计划导入失败：${pendingPlan.issues.map((issue) => issue.message).join('; ')}`)
      }
      await appendInboxItem(inboxItemDraft({
        itemId: 'I-plan',
        kind: 'plan-approval',
        priority: 'urgent',
        title: '计划待确认 · v1',
        body: '导出功能 · 3 个 Feature · 7 个任务',
        planId: pendingPlan.planId,
        taskId: null,
        actions: [inboxAction('approve', '同意执行', true)],
        createdAt: atLocal(19, 24),
      }), 'plugin')
    }

    await appendInboxItem(inboxItemDraft({
      itemId: 'I-patch',
      kind: 'replan',
      priority: mainOverview ? 'urgent' : 'high',
      title: '计划补丁 v3',
      body: mainOverview
        ? 'T4 停滞 3 轮 · 拆成 T4a、T4b\n− T4 导出按钮\n+ T4a 按钮 · + T4b 设置项'
        : 'T4 停滞 3 轮 · 拆分\n\n新增 2 个任务：T4a、T4b',
      planId: PLAN_ID,
      taskId: null,
      actions: mainOverview
        ? [inboxAction('reject_patch', '退回'), inboxAction('apply_patch', '批准', true)]
        : [inboxAction('apply_patch', '批准补丁', true), inboxAction('reject_patch', '驳回')],
      createdAt: atLocal(19, 22),
    }), 'plugin')
  }

  const seedInboxAlerts = async (t2: SeedDispatch, t4: SeedDispatch, docSessionId: SessionId, approval: SeedApproval): Promise<void> => {
    await appendInboxItem(inboxItemDraft({
      itemId: 'I-conflict',
      kind: 'conflict',
      priority: 'high',
      title: '跨主题冲突',
      body: mainOverview ? '导出 API × 导出按钮 · schema.ts' : '导出 API × 导出按钮',
      planId: PLAN_ID,
      taskId: 'T4',
      sessionId: t4.sessionId,
      actions: [inboxAction('answer', '回复', true), inboxAction('cancel', '取消任务')],
      createdAt: mainOverview ? atLocal(19, 21) : atLocal(19, 23),
    }), 'plugin')

    await appendInboxItem(inboxItemDraft({
      itemId: 'I-approval',
      kind: 'approval',
      priority: 'normal',
      title: '权限审批',
      body: isTopicsScene ? '请求 danger-full-access，在仓库外生成示例文件。' : '导出文档 · danger-full-access',
      planId: PLAN_ID,
      taskId: 'T5',
      sessionId: docSessionId,
      approval: {
        requestId: approval.approvalRequestId,
        tool: 'bash',
        command: approval.approvalCommand,
      },
      actions: [inboxAction('allow_once', '允许一次', true), inboxAction('reject', '拒绝'), inboxAction('open_session', '打开会话')],
      createdAt: atLocal(19, 10),
    }), 'watchdog')

    await appendInboxItem(inboxItemDraft({
      itemId: 'I-alert',
      kind: 'alert',
      priority: 'normal',
      title: '主题无响应',
      body: mainOverview ? '导出文档 · 已自动询问一次' : isTopicsScene ? '空闲 12 分钟未上报，自动询问后仍无回应。' : '导出文档 · 已自动询问',
      planId: PLAN_ID,
      taskId: 'T5',
      sessionId: docSessionId,
      actions: [inboxAction('requeue', '重新派发', true), inboxAction('cancel', '取消任务')],
      createdAt: atLocal(19, 19),
    }), 'watchdog')

    // 运行总览画板还没出现「高敏感合并」：T2 刚进合并队列，还没到那条。
    if (!mainOverview) {
      await appendInboxItem(inboxItemDraft({
        itemId: 'I-merge',
        kind: 'merge-high-risk',
        priority: 'low',
        title: '高敏感合并',
        body: '导出 API · 触及 AGENTS.md',
        planId: PLAN_ID,
        taskId: 'T2',
        sessionId: t2.sessionId,
        actions: [inboxAction('open', '查看', true)],
        createdAt: atLocal(19, 16),
      }), 'plugin')
    }
  }

  const seedOverviewNotificationTrim = async (): Promise<void> => {
    if (mainOverview) {
      // 18:58 画板里的「导出 API 合入 main」：历史计划里那条任务走到 merged，文案仍由 notificationsView 生成。
      const historyMerged = await ports.events.append([
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'pending', to: 'ready', cause: 'deps_met', note: null } },
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'ready', to: 'reserved', cause: 'scheduled', note: null } },
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'reserved', to: 'dispatched', cause: 'delivered', note: null } },
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'dispatched', to: 'running', cause: 'first_turn', note: null } },
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'running', to: 'reported', cause: 'reported_done', note: null } },
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'reported', to: 'in_review', cause: 'review_requested', note: null } },
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'in_review', to: 'merge_ready', cause: 'review_pass', note: null } },
        { at: atLocal(18, 58), projectId: PROJECT_ID, type: 'task.status_changed', actor: 'plugin', payload: { taskId: HISTORY_TASK_ID, from: 'merge_ready', to: 'done', cause: 'merged', note: '合并 a1c9e02' } },
      ])
      for (const event of historyMerged) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
      // 通知只留最近 6 条未读：把更早的标记为已读（事件，不改组件）。
      const projection = await store.snapshot()
      const view = notificationsView({ events: await ports.events.read(), projection, topics: await topics.list() })
      const newestFirst = [...view.entries].sort((left, right) => right.seq - left.seq)
      const cutoff = newestFirst[6]?.seq ?? 0
      if (cutoff > 0) {
        await ports.events.append([{
          at: ports.clock.now(),
          projectId: PROJECT_ID,
          type: 'notification.read',
          actor: 'user',
          payload: { upToSeq: cutoff },
        }])
      }
    }
  }

  const seedT5Release = async (): Promise<void> => {
    // 主题页和运行总览的画板里这个会话还在（主题无响应、健康「可疑 1」要读它），这两个场景不释放。
    if (!isTopicsScene && !mainOverview) {
      // 19:24 固定设计稿时刻；同一时刻释放 T5 的无响应会话（session_lost）。
      // 任务仍是 suspect、收件箱条目保留，用时还是 44/40；项目记忆的「在跑会话」从 3 回到 2，
      // r2 的送达与设计稿一样是 2/2。
      ports.clock.set(atLocal(19, 24))
      const t5Assignment = [...(await store.snapshot()).assignments.values()].find(
        (assignment) => assignment.taskId === 'T5' && assignment.state !== 'released',
      )
      if (t5Assignment === undefined) throw new Error('design 种子 T5 的在途 assignment 不存在')
      const t5Released = await ports.events.append([{
        at: ports.clock.now(),
        projectId: PROJECT_ID,
        type: 'assignment.released',
        actor: 'watchdog',
        payload: { assignmentId: t5Assignment.assignmentId, reason: 'session_lost' },
      }])
      for (const event of t5Released) ports.publisher.publish(PROJECT_ID, { type: 'event', event })
    }
  }

  /**
   * 「计划补丁」条目的批准 / 驳回：设计稿的条目 itemId 与核心生成的提案不同，
   * 先按 itemId 找，再退回同计划最后一条打开的提案；找不到时仍交给通用收件箱处置器。
   * 返回 true 表示动作已在这里处理完。
   */
  const resolvePatchInbox = async (itemId: string, actionId: string, note: string): Promise<boolean> => {
    const projection = await store.snapshot()
    const item = projection.inbox.get(itemId)
    if (item?.kind !== 'replan') return false
    const proposals = [...projection.proposals.values()]
    const proposal = proposals.find((candidate) => candidate.inboxItemId === itemId)
      ?? proposals.filter((candidate) => candidate.status === 'open' && candidate.planId === item.planId).at(-1)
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
    if (proposal.inboxItemId !== itemId) {
      const latest = await store.snapshot()
      if (latest.inbox.get(itemId)?.resolvedAt === null) {
        const trimmed = note.trim()
        await closeInboxItem(itemId, trimmed === '' ? actionId : `${actionId}：${trimmed}`)
      }
    }
    return true
  }

  const runSeed = async (): Promise<number> => {
    // 运行总览把开工提前到 18:02（画板第一段 lane 的起点）；其余画板仍从 18:30 开始。
    const planStart = mainOverview ? atLocal(17, 58) : atLocal(18, 30)
    const t1Start = mainOverview ? atLocal(18, 2) : atLocal(18, 31)
    const t4Start = mainOverview ? atLocal(18, 24) : atLocal(18, 35)
    const t1Done = mainOverview ? atLocal(18, 47) : atLocal(18, 52)
    const t2Start = mainOverview ? atLocal(18, 47) : atLocal(18, 52)
    const t4Merge = mainOverview ? atLocal(19, 14) : atLocal(19, 15)
    await seedProjectSetup()
    await seedTopicsScene()
    const docSessionId = await seedPlanSetup(planStart)
    await seedOverviewHistory()
    const t1 = await seedDispatchT1(t1Start)
    const t4 = await seedDispatchT4(t4Start)
    const t5 = await seedDispatchT5(docSessionId)
    await seedT4Progress(t4)
    await seedT5Asset(t5)
    await seedT1Done(t1, t1Done)
    const t2 = await seedT2Rotate(t2Start, t5)
    await seedDecisions(t2, t4)
    await seedPolicyR2()
    await seedConventions()
    const { itemNow, isEditScene } = await seedWorkItemDocs(t2, t4)
    await seedW1Annotations(itemNow, isEditScene)
    await seedDiagramAnnotations(itemNow)
    await seedCanvasAnnotations(itemNow)
    const approval = await seedApproval(t5)
    await seedT4Merge(t4, t4Merge)
    await seedOrderDecision()
    await seedT2Review(t2)
    await seedTopicsEvents(t2, t4)
    await seedCloseSuperseded()
    await seedInboxPlanAndPatch()
    await seedInboxAlerts(t2, t4, docSessionId, approval)
    await seedOverviewNotificationTrim()
    await seedT5Release()
    return ports.events.head()
  }

  let started: Promise<number> | null = null
  let seeded = false
  /** 种子最后一条事件的 seq；之后追加的事件仍走 activityEntries。 */
  let seededSeq = 0
  if (stream.heartbeatMs > 0) {
    stream.subscribe((event) => {
      if (event.type === 'heartbeat' && seeded) ports.clock.advance(stream.heartbeatMs / 1000)
    })
  }

  return {
    start() {
      started ??= runSeed().then((seq) => {
        seeded = true
        seededSeq = seq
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

    async notifications(): Promise<NotificationsView> {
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
      const timeline: PlanTimeline = buildPlanTimeline({
        now: ports.clock.now(),
        plan,
        features: [...projection.features.values()],
        tasks: [...projection.tasks.values()],
        assignments: [...projection.assignments.values()],
        events,
      })
      return timeline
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
      if (seededSeq === 0) return DESIGN_ACTIVITY
      const events = await ports.events.read()
      const entries = activityEntries(
        events,
        { plans: await store.snapshot(), workItems: projectWorkItems(EMPTY_WORK_ITEMS, events) },
      )
      return [
        ...entries.filter((entry) => entry.seq > seededSeq),
        ...DESIGN_ACTIVITY,
        ...entries.filter((entry) => entry.seq <= seededSeq && Date.parse(entry.at) <= Date.parse(DESIGN_ACTIVITY_OLDEST)),
      ]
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

    async progressCounts() {
      const [events, projection] = await Promise.all([ports.events.read(), store.snapshot()])
      const counts = new Map<string, number>()
      for (const event of events) {
        if (event.type !== 'assignment.progress') continue
        const assignment = projection.assignments.get(event.payload.assignmentId)
        if (assignment !== undefined) {
          counts.set(assignment.taskId, (counts.get(assignment.taskId) ?? 0) + 1)
        }
      }
      return counts
    },
  }
}
