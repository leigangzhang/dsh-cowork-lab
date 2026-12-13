/**
 * 原型样式：共享控件表（CWK_CSS，含 --cwk-* 别名层）+ 宿主壳与面板的规则。
 * 颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*（4/8/12/16/20/28）。
 * Google 文档式：浅灰蓝底、白色圆角面板、下划线标签、少边框。
 */
import { CWK_CSS } from './shared/ui/styles.ts'
import { DESIGN_TOKENS_CSS } from './kit/design-tokens.ts'
import { KIT_CSS } from './kit/kit-styles.ts'
import { DAG_CSS } from './panel/plan-dag-styles.ts'
import { DIAGRAM_CSS } from './panel/diagram-view-styles.ts'
import { CANVAS_CSS } from './panel/canvas-view-styles.ts'
import { ARTIFACT_STUDIO_CSS } from './panel/artifact-studio-styles.ts'
import { ANNOTATION_CSS, ATTACHMENT_CSS } from './panel/annotation-styles.ts'
import { BLOCK_EDITOR_CSS } from './panel/block-editor-styles.ts'
import { WORK_ITEM_LIST_CSS } from './panel/work-item-list-styles.ts'
import { ACTIVITY_STREAM_CSS } from './panel/activity-stream-styles.ts'
import { PROJECT_MEMORY_CSS } from './panel/project-memory-styles.ts'
import { TOPIC_LIST_CSS } from './panel/topic-list-styles.ts'
import { COWORK_ALIASES, COWORK_DARK_OVERRIDES, type CoworkColorRole } from './shared/theme.ts'

/**
 * 宿主 token 模拟：真实宿主在 body 上发布 --dsw-alias-*，亮暗两套。这里用 theme.ts 的设计值模拟，
 * 让 --cwk-* 走「宿主发布了别名」这条路径，与插件在宿主里的表现一致。
 * （theme.ts 的暗色兜底块选择器只给第一个选择器加了 body 前缀，宿主不发布别名时
 * .cwk-root 在亮色下也会拿到暗色兜底；已记入交接文档，等 dsh-cowork 修。）
 */
function hostTokens(pick: (role: CoworkColorRole) => string): string {
  // 多个角色共用一个宿主别名（accent 与 model）时，宿主只发布一个值：取第一个角色的。
  const seen = new Set<string>()
  return (Object.keys(COWORK_ALIASES) as CoworkColorRole[])
    .filter((role) => !seen.has(COWORK_ALIASES[role].token) && seen.add(COWORK_ALIASES[role].token) !== undefined)
    .map((role) => `  --dsw-${COWORK_ALIASES[role].token}: ${pick(role)};`)
    .join('\n')
}
/** 设计稿亮色值（design/README.md），覆盖 theme.ts 的兜底值；暗色仍走 COWORK_DARK_OVERRIDES。 */
const DESIGN_LIGHT_OVERRIDES: Readonly<Record<CoworkColorRole, string>> = Object.freeze({
  ink: '#1f1f1f',
  muted: '#444746',
  soft: '#5f6368',
  border: '#c4c7c5',
  borderSoft: '#e3e3e3',
  surface: '#ffffff',
  surfaceMuted: '#f0f4f9',
  page: '#f0f4f9',
  accent: '#175cd3',
  accentSoft: '#e8f0fe',
  success: '#0d652d',
  successSoft: '#e6f4ea',
  warn: '#b06000',
  warnSoft: '#fef7e0',
  danger: '#b3261e',
  dangerSoft: '#fce8e6',
  model: '#6941c6',
  modelSoft: '#efedff',
})
const HOST_TOKENS_CSS = [
  'body {',
  hostTokens((role) => DESIGN_LIGHT_OVERRIDES[role]),
  '}',
  'body[data-ds-dark-theme] {',
  hostTokens((role) => COWORK_DARK_OVERRIDES[role]),
  '}',
].join('\n')

const LAB_CSS = `
html, body { margin: 0; height: 100%; }
body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif; font-size: 13px; }
#root { height: 100%; }

.cwl-host {
  height: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--cwl-sidebar-width, minmax(360px, 34%));
  grid-template-rows: 44px minmax(0, 1fr);
  gap: 8px;
  padding: 0 8px 8px;
  box-sizing: border-box;
  background: var(--cwk-page);
  color: var(--cwk-ink);
}
.cwl-host-bar { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; }
.cwl-host-title { font-weight: 500; }
.cwl-host-meta { color: var(--cwk-muted); font-size: 12px; }
.cwl-host-stream {
  margin-left: auto; display: inline-flex; align-items: center; gap: 6px;
  color: var(--cwk-soft); font-size: 11px;
}
.cwl-host-main, .cwl-host-sidebar {
  background: var(--cwk-surface);
  border-radius: var(--cwk-radius-md);
  min-height: 0;
  overflow: hidden;
}
.cwl-host-main { display: flex; align-items: center; justify-content: center; }
.cwl-host-placeholder { color: var(--cwk-soft); }

/* T-0044：左侧主区 Chat / Cowork 标签与 Artifact 工作室容器。 */
.cwl-main { display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; }
.cwl-main-head {
  flex-shrink: 0; padding: 12px 20px 0;
  display: flex; flex-direction: column; gap: 2px;
  border-bottom: 1px solid var(--cwk-borderSoft);
}
.cwl-main-title {
  margin: 0; display: flex; align-items: center; gap: 8px;
  color: var(--cwk-ink); font-size: 13px; font-weight: 500; line-height: 1.5;
}
.cwl-main-project { color: var(--cwk-soft); font-size: 12px; font-weight: 400; line-height: 1.5; }
.cwl-main-tabs { display: flex; gap: 4px; }
.cwl-main-tab {
  border: 0; border-bottom: 3px solid transparent;
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 13px; font-weight: 400; line-height: 1.5;
  padding: 10px 12px 8px; cursor: pointer;
}
.cwl-main-tab:hover { color: var(--cwk-ink); }
.cwl-main-tab[aria-selected="true"] { color: var(--cwk-accent); border-bottom-color: var(--cwk-accent); font-weight: 500; }
.cwl-main-tab:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; border-radius: var(--cwk-radius-xs); }
.cwl-main-body { flex: 1; min-height: 0; overflow: auto; padding: 18px 26px 20px; box-sizing: border-box; }
.cwl-main-chat {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
  min-height: 100%; color: var(--cwk-soft); text-align: center;
}
.cwl-main-chat-title { margin: 0; color: var(--cwk-muted); font-size: 13px; font-weight: 500; }
.cwl-main-chat-note { margin: 0; font-size: 12px; }
.cwl-host-sidebar { display: flex; flex-direction: column; position: relative; }
/* 右侧栏宽度：?sidebar=wide|<px>|<n>% 或拖左边缘（双击复原）。手柄平时透明，不影响截图基线。 */
.cwl-host-resizer {
  position: absolute; top: 0; bottom: 0; left: 0; width: 6px; z-index: 5;
  cursor: col-resize; touch-action: none;
}
.cwl-host-resizer:hover, .cwl-host-resizer[data-dragging="true"] { box-shadow: inset 2px 0 0 var(--cwk-accent); }
.cwl-host[data-resizing="true"] { cursor: col-resize; user-select: none; }
.cwl-host[data-resizing="true"] iframe { pointer-events: none; }
.cwl-host-tabs {
  display: flex;
  gap: 4px;
  padding: 0 12px;
  border-bottom: 0.5px solid var(--cwk-borderSoft);
}
.cwl-host-tab {
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--cwk-muted);
  font: inherit;
  font-weight: 400;
  padding: 10px 8px 8px;
  cursor: pointer;
}
.cwl-panel-tabs {
  display: flex;
  gap: 4px;
  padding: 6px 12px 0;
  border-bottom: 1px solid var(--cwk-borderSoft);
}
.cwl-panel-tab {
  border: 0;
  border-bottom: 3px solid transparent;
  background: transparent;
  color: var(--cwk-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  padding: 12px 12px 10px;
  cursor: pointer;
}
.cwl-host-tab[aria-selected="true"], .cwl-panel-tab[aria-selected="true"] {
  color: var(--cwk-accent);
  border-bottom-color: var(--cwk-accent);
  font-weight: 500;
}
.cwl-host-tab:focus-visible, .cwl-panel-tab:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; border-radius: var(--cwk-radius-xs); }
.cwl-host-tab-body { flex: 1; min-height: 0; display: flex; }

.cwl-panel { flex: 1; display: flex; flex-direction: column; min-height: 0; min-width: 0; container: cwl-panel / inline-size; }
/* 运行总览页头（Main 画板）：Cowork · 项目名 · 运行状态；其他标签不渲染这一行。 */
.cwl-panel-status {
  display: flex; align-items: center; gap: 10px; flex: none;
  height: 42px; box-sizing: border-box; padding: 10px 16px 0;
  background: var(--cwk-surface); color: var(--cwk-ink);
}
.cwl-panel-heading { margin: 0; font-size: 15px; font-weight: 500; line-height: 1.5; }
.cwl-panel-project { font-size: 12px; color: var(--cwk-soft); }
.cwl-panel-run {
  margin-left: 4px; display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-successSoft); color: var(--cwk-success);
  font-size: 12px; line-height: 1.5; white-space: nowrap;
}
.cwl-panel-run-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--cwk-success); flex: none; }
.cwl-panel-icon {
  margin-left: auto; width: 32px; height: 32px; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: var(--cwk-radius-md); background: transparent; color: var(--cwk-muted);
  cursor: pointer;
}
.cwl-panel-icon:hover { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-panel-icon:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }
/* 有页头时标签条紧贴页头（Main 画板没有 Topics/Memory 画板顶部那 6px 留白）。 */
.cwl-panel:has(> .cwl-panel-status) > .cwl-panel-tabs { padding-top: 0; }
/* 窄面板（活动流画板 420 宽）用紧凑标签条；宽面板保持原样。 */
@container cwl-panel (max-width: 480px) {
  .cwl-panel-tabs { gap: 2px; padding: 6px 8px 0; }
  .cwl-panel-tab { padding: 10px 12px 8px; }
}
.cwl-panel-body { flex: 1; min-height: 0; overflow: auto; padding: 16px; }
.cwl-empty {
  padding: 24px 16px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  color: var(--cwk-muted);
  text-align: center;
}
`

const GALLERY_CSS = `
.cwl-gallery {
  min-height: 100%; box-sizing: border-box; padding: 24px 32px 48px;
  background: var(--cwk-page); color: var(--cwk-ink);
  display: flex; flex-direction: column; gap: 12px;
}
.cwl-gallery-h1 { margin: 0 0 4px; font-size: 18px; font-weight: 500; }
.cwl-gallery-section { background: var(--cwk-surface); border-radius: var(--cwk-radius-md); padding: 16px 20px; }
.cwl-gallery-h2 { margin: 0 0 12px; font-size: 13px; font-weight: 500; color: var(--cwk-muted); }
.cwl-gallery-row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 12px; }
.cwl-gallery-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 240px)); gap: 12px; }
.cwl-gallery-block { flex: 1 1 280px; min-width: 0; }
.cwl-gallery .cwl-menu-anchor { height: 128px; }
.cwl-swatch { display: flex; align-items: center; gap: 8px; width: 160px; font-size: 12px; color: var(--cwk-muted); }
.cwl-swatch-chip { width: 28px; height: 28px; border-radius: var(--cwk-radius-sm); box-shadow: inset 0 0 0 0.5px var(--cwk-border); }
.cwl-radius {
  width: 72px; height: 56px; display: flex; align-items: center; justify-content: center;
  background: var(--cwk-accentSoft); color: var(--cwk-accent); font-size: 12px;
}
`

export const LAB_STYLESHEET = `${HOST_TOKENS_CSS}\n${DESIGN_TOKENS_CSS}\n${CWK_CSS}\n${KIT_CSS}\n${DAG_CSS}\n${DIAGRAM_CSS}\n${CANVAS_CSS}\n${ARTIFACT_STUDIO_CSS}\n${ANNOTATION_CSS + ATTACHMENT_CSS}\n${BLOCK_EDITOR_CSS}\n${WORK_ITEM_LIST_CSS}\n${ACTIVITY_STREAM_CSS}\n${PROJECT_MEMORY_CSS}\n${TOPIC_LIST_CSS}\n${LAB_CSS}\n${GALLERY_CSS}`
