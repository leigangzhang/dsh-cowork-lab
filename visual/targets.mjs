/**
 * 视觉对比目标：设计稿的一块区域 ↔ 应用里的一个状态。只有 Claude 改本文件（阈值与裁切就是验收标准）。
 *
 * - board / clip：design/html/<board>.dc.html 里要对比的元素；clip 省略时是整块画板。
 * - hide：对比前在设计稿里 display:none 的元素（宿主标签等不归我们画的部分）。
 * - notes：设计稿里写给评审看的说明文字，匹配到后隐藏，应用里不要实现。
 * - query / steps：应用地址参数与要依次点击的 data-testid。
 * - view：应用只留哪块（VIEWS），视口 = 设计稿裁切尺寸，所以两张图同尺寸。
 * - wait：截图前必须可见的 data-testid。
 * - limits：通过阈值（百分比）。image = 差异像素 / 全图；content = 细节像素（文字、边线、图形边缘）里不一致的比例。
 *   image 管底色与大块面，content 管文字和线条的位置与颜色；两个都要过。
 */
export const LIMITS = { image: 0.5, content: 5 }
/** 图形由 React Flow / Mermaid / Excalidraw / CodeMirror 画的页面：线条位置由引擎决定，放宽。 */
const ENGINE = { image: 2, content: 15 }

const FULL = '.cwl-host{display:block!important;padding:0!important}.cwl-host-bar{display:none!important}'
const FILL = 'height:100vh!important;width:100vw!important;border-radius:0!important'
const PANEL = `${FULL}.cwl-host-main,.cwl-host-tabs,.cwl-host-resizer{display:none!important}.cwl-host-sidebar{${FILL}}`
export const VIEWS = {
  /** 右侧栏内容（不含宿主标签）。 */
  panel: PANEL,
  /** 计划卡片单独铺满。 */
  plan: `${PANEL}.cwl-panel-tabs,.cwl-panel-status,.cwl-plan-layout-side{display:none!important}.cwl-plan-layout{display:block!important;padding:0!important}.cwl-plan-layout-main{padding:0!important}.cwl-plan-layout-main>:not([data-testid="plan-views"]){display:none!important}`,
  /** 收件箱列单独铺满。 */
  inbox: `${PANEL}.cwl-panel-tabs,.cwl-panel-status,.cwl-plan-layout-main{display:none!important}.cwl-plan-layout{display:block!important;padding:0!important}.cwl-plan-layout-side{padding:0!important;border:0!important}.cwl-plan-layout-side>:not([data-testid="inbox"]){display:none!important}`,
  /** 运行参数对话框铺满：设计稿只画了对话框本身。 */
  dialog: `${PANEL}[data-testid="run-params-dialog"]{position:fixed!important;inset:0!important;width:100vw!important;max-width:none!important;height:100vh!important;max-height:none!important;border-radius:0!important;margin:0!important;box-sizing:border-box!important}`,
  /** 左侧主区。 */
  main: `${FULL}.cwl-host-sidebar{display:none!important}.cwl-host-main{${FILL}}`,
}

const HOST_TABS = '[aria-label="右侧栏标签"]'
const DESIGN = 'hb=0&demo=design'

export const TARGETS = [
  { id: 'main-overview', title: '运行总览', board: 'Main', clip: 'section[aria-label="Cowork 面板"]', query: `${DESIGN}&scene=main-overview`, view: 'panel', wait: 'plan-views', limits: ENGINE },
  { id: 'plan-dag', title: '计划 · DAG', board: 'PlanDag', query: DESIGN, view: 'plan', steps: ['dag-node-T2'], wait: 'dag-detail', limits: ENGINE },
  { id: 'plan-list', title: '计划 · 列表', board: 'PlanList', query: DESIGN, view: 'plan', steps: ['plan-view-tab-list'], notes: ['点行展开同 DAG'] },
  { id: 'plan-gantt', title: '计划 · 甘特', board: 'PlanGantt', query: DESIGN, view: 'plan', steps: ['plan-view-tab-gantt'], notes: ['预计段随调度器'] },
  { id: 'inbox', title: '收件箱列表', board: 'Inbox', clip: 'section[aria-label="收件箱列表"]', query: DESIGN, view: 'inbox', wait: 'inbox' },
  { id: 'topics', title: '主题', board: 'Topics', query: `${DESIGN}&scene=topics`, view: 'panel', steps: ['panel-tab-topics', 'topic-filter-topic-export-doc'], wait: 'topic-list' },
  { id: 'memory', title: '项目记忆', board: 'Memory', query: DESIGN, view: 'panel', steps: ['panel-tab-memory'], wait: 'project-memory' },
  { id: 'run-params', title: '运行参数', board: 'Settings', query: DESIGN, view: 'dialog', steps: ['panel-run-params'], wait: 'run-params-dialog' },
  { id: 'studio', title: 'Artifact 工作室', board: 'Studio', clip: 'section[aria-label="Artifact 工作室"]', query: `${DESIGN}&main=cowork&scene=studio`, view: 'main', wait: 'artifact-studio' },
  { id: 'activity', title: '活动流', board: 'Studio', clip: 'section[aria-label="Cowork 面板"]', query: DESIGN, view: 'panel', steps: ['panel-tab-activity'] },
  { id: 'work-item-read', title: '工作项 · 阅读', board: 'WorkItemSidebar', clip: 'section[aria-label="右侧栏"]', hide: [HOST_TABS], notes: ['宿主 MarkdownText 渲染', '批注 · 宽度', '左侧 Cowork 区只放'], query: DESIGN, view: 'panel', steps: ['panel-tab-work-items', 'work-item-row-W1'], wait: 'work-item-tab' },
  { id: 'work-item-edit', title: '工作项 · 编辑', board: 'WorkItemDoc', clip: 'section[aria-label="工作项查看器"]', hide: [HOST_TABS], notes: ['批注贴在被批注的位置旁', '粘贴图片自动上传'], query: `${DESIGN}&scene=work-item-edit`, view: 'panel', steps: ['panel-tab-work-items', 'work-item-row-W1', 'work-item-mode-edit', 'edit-block-3'], wait: 'block-editor-input', limits: ENGINE },
  { id: 'diagram', title: '工作项 · 图表', board: 'Diagram', clip: 'section[aria-label="图表查看器"]', hide: [HOST_TABS], notes: ['新建图表时从 6 类'], query: DESIGN, view: 'panel', steps: ['panel-tab-work-items', 'work-item-row-W2', 'diagram-mode-split', 'diagram-source-line-3'], limits: ENGINE },
  { id: 'canvas', title: '工作项 · 画布', board: 'Excalidraw', clip: 'section[aria-label="画布查看器"]', hide: [HOST_TABS], notes: ['打开时先显示缓存'], query: DESIGN, view: 'panel', steps: ['panel-tab-work-items', 'work-item-row-W3', 'canvas-mode-edit'], wait: 'canvas-props', limits: ENGINE },
]
