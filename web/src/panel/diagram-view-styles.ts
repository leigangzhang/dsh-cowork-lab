/**
 * 图表工作项样式（P6，T-0039；按 Diagram.dc.html 对齐）。
 * 颜色只用 var(--cwk-*) / var(--cwl-*)；字重 ≤ 500；圆角只用 --cwk-radius-*（圆点与徽标除外）。
 * Pele 的 SVG 通过 --pele-* 变量接上同一套 token，选中高亮用 data-highlighted 标记。
 */
export const DIAGRAM_CSS = `
.cwl-work-item-body-diagram { padding: 0; overflow: hidden; display: flex; }
.cwl-diagram {
  flex: 1; min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  background: var(--cwk-surface);
  color: var(--cwk-ink);
  font-size: 13px;
  line-height: 1.5;
}

/* 顶部栏 */
.cwl-diagram-head {
  flex: 0 0 auto;
  display: flex; align-items: center; gap: 10px;
  padding: 12px 20px;
  min-width: 0;
}
.cwl-diagram-back {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 0; border: 0; background: transparent;
  color: var(--cwk-muted); cursor: pointer; flex: none;
}
.cwl-diagram-back:hover { color: var(--cwk-ink); }
.cwl-diagram-title {
  margin: 0; font-size: 18px; font-weight: 500; line-height: 1.5;
  color: var(--cwk-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.cwl-diagram-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px; color: var(--cwk-soft);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  min-width: 0;
}
.cwl-diagram-type {
  flex: none;
  font-size: 12px; line-height: 1.5;
  color: var(--cwl-selected-ink);
  background: var(--cwk-accentSoft);
  border-radius: var(--cwk-radius-sm);
  padding: 2px 8px;
}
.cwl-diagram-head-tools {
  margin-left: auto;
  display: flex; align-items: center; gap: 8px;
  flex: none;
}
.cwl-diagram-seg {
  display: inline-flex;
  border: 1px solid var(--cwk-border);
  border-radius: var(--cwk-radius-md);
  overflow: hidden;
  font-size: 12px;
}
.cwl-diagram-seg-btn {
  margin: 0; padding: 5px 12px;
  border: 0; border-left: 1px solid var(--cwk-border); border-radius: 0;
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; line-height: 1.5;
  cursor: pointer;
}
.cwl-diagram-seg-btn:first-child { border-left: 0; }
.cwl-diagram-seg-btn:hover { background: var(--cwk-surfaceMuted); }
.cwl-diagram-seg-btn[aria-selected="true"] {
  background: var(--cwl-selected);
  color: var(--cwl-selected-ink);
}
.cwl-diagram-anno-toggle {
  height: 32px; padding: 0 12px;
  border-radius: var(--cwk-radius-md);
  border: 1px solid var(--cwk-border);
  background: var(--cwk-surface);
  color: var(--cwk-accent);
  font: inherit; font-size: 12px;
  cursor: pointer;
}
.cwl-diagram-anno-toggle:hover { background: var(--cwk-surfaceMuted); }

/* 主工作区（左源码 · 中预览 · 右批注） */
.cwl-diagram-workspace {
  flex: 1; min-height: 0;
  display: flex;
  border-top: 1px solid var(--cwk-borderSoft);
  overflow: hidden;
}
.cwl-diagram[data-aside="stack"] .cwl-diagram-workspace {
  flex-wrap: wrap;
}

/* 左栏：源码 */
.cwl-diagram-src-pane {
  width: 441px; flex: none; box-sizing: border-box;
  border-right: 1px solid var(--cwk-borderSoft);
  background: var(--cwk-surface);
  display: flex; flex-direction: column;
  min-height: 0; position: relative;
}
.cwl-diagram-src-pane[hidden] { display: none; }
.cwl-diagram[data-mode="source"] .cwl-diagram-src-pane {
  width: auto; flex: 1; min-width: 0; border-right: 0;
}
.cwl-diagram[data-aside="stack"] .cwl-diagram-src-pane {
  width: auto; flex: 1 1 200px; min-width: 0;
}
.cwl-diagram-src-head {
  flex: 0 0 auto;
  display: flex; align-items: center; gap: 8px;
  padding: 8px 12px;
  font-size: 12px; line-height: 1.5;
  color: var(--cwk-soft);
  border-bottom: 1px solid var(--cwl-hairline);
}
.cwl-diagram-src-rev { margin-left: auto; }
.cwl-diagram-source { flex: 1; min-height: 0; }
.cwl-diagram-source .cm-editor { height: 100%; }
.cwl-diagram-source .cm-scroller { overflow: auto; }
.cwl-diagram-src-hl {
  background: var(--cwk-accentSoft);
  box-shadow: inset 3px 0 0 var(--cwk-accent);
}
.cwl-diagram-src-suggest {
  background: var(--cwk-successSoft);
}
.cwl-diagram-gutter-add {
  color: var(--cwk-success);
}

/* 源码保存栏 */
.cwl-diagram-src-bar {
  flex: 0 0 auto;
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  padding: 6px 12px;
  border-top: 1px solid var(--cwl-hairline);
  background: var(--cwk-surface);
}
.cwl-diagram-src-status { color: var(--cwk-soft); font-size: 12px; }
.cwl-diagram-src-status[data-state="dirty"] { color: var(--cwk-warn); }
.cwl-diagram-src-status[data-state="saved"] { color: var(--cwk-success); }
.cwl-btn.cwl-diagram-src-save { margin-left: auto; height: 28px; padding: 0 12px; font-size: 12px; }
.cwl-btn.cwl-diagram-src-discard { height: 28px; padding: 0 12px; font-size: 12px; }
.cwl-diagram-src-warn { flex: 1 1 100%; color: var(--cwk-warn); font-size: 12px; line-height: 1.5; }
.cwl-diagram-src-error {
  flex: 0 0 auto;
  margin: 0; padding: 4px 12px 8px;
  background: var(--cwk-surface);
  color: var(--cwk-danger); font-size: 12px; line-height: 1.5;
}

/* 错误提示条 */
.cwl-diagram-error {
  flex: 0 0 auto;
  margin: 0 12px 12px;
  padding: 8px 10px;
  border: 0; border-radius: var(--cwk-radius-md);
  background: var(--cwk-dangerSoft); color: var(--cwk-danger);
  font: inherit; font-size: 12px; line-height: 1.5; text-align: left;
  display: flex; gap: 8px; align-items: flex-start;
  cursor: pointer;
}
.cwl-diagram-error:hover { background: color-mix(in srgb, var(--cwk-danger) 14%, var(--cwk-dangerSoft)); }
.cwl-diagram-error:focus-visible { outline: 2px solid var(--cwk-danger); outline-offset: 2px; }
.cwl-diagram-error-text-body { overflow-wrap: anywhere; }
.cwl-diagram-error-jump { margin-left: auto; white-space: nowrap; color: var(--cwk-accent); }

/* 中栏：预览 */
.cwl-diagram-preview-pane {
  flex: 1; min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  background: var(--cwl-panel-tint);
}
.cwl-diagram-preview-pane[hidden] { display: none; }
.cwl-diagram[data-aside="stack"] .cwl-diagram-preview-pane {
  flex: 1 1 200px;
}
.cwl-diagram-preview-head {
  flex: 0 0 auto;
  display: flex; align-items: center; gap: 4px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--cwl-hairline);
}
.cwl-diagram-preview-head > .cwl-diagram-meta { white-space: nowrap; flex-shrink: 0; }
.cwl-diagram-preview-tools {
  margin-left: auto;
  display: flex; align-items: center; gap: 2px;
  flex-wrap: wrap;
}
.cwl-diagram-ib {
  width: 30px; height: 30px;
  border: 0; background: transparent;
  border-radius: var(--cwk-radius-sm);
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--cwk-muted);
  font: inherit; font-size: 13px;
  cursor: pointer; padding: 0;
}
.cwl-diagram-ib:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-diagram-ib:disabled { opacity: 0.45; cursor: default; }
.cwl-diagram-ib-text { width: auto; padding: 0 8px; font-size: 12px; }
.cwl-diagram-ib-convert {
  width: auto; padding: 0 10px; font-size: 12px;
  background: var(--cwk-surfaceMuted);
}
.cwl-diagram-ib-convert:hover:not(:disabled) { background: var(--cwk-accentSoft); color: var(--cwk-accent); }
.cwl-diagram-zoom {
  width: 44px; text-align: center;
  font-size: 12px; color: var(--cwk-soft);
}
.cwl-diagram-tool-sep {
  width: 1px; height: 18px;
  background: var(--cwk-borderSoft);
  margin: 0 4px;
}

.cwl-diagram-preview {
  flex: 1; min-height: 0;
  position: relative;
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  overflow: hidden;
  padding: 16px;
}
.cwl-diagram-preview[data-stale="true"] .cwl-diagram-svg { opacity: 0.92; }
.cwl-diagram-canvas {
  position: relative;
  flex: 1; width: 100%; min-width: 0; min-height: 0;
  display: flex; align-items: center; justify-content: center;
}
.cwl-diagram-svg {
  position: relative;
  width: 100%; height: 100%;
  display: flex; align-items: center; justify-content: center;
  min-height: 0;
  --pele-bg: var(--cwl-panel-tint);
  --pele-fg: var(--cwk-ink);
  --pele-muted: var(--cwk-muted);
  --pele-line: var(--cwk-soft);
  --pele-surface: var(--cwk-surface);
  --pele-surface-alt: var(--cwk-surfaceMuted);
  --pele-border: var(--cwl-bar-run);
  --pele-accent: var(--cwk-accent);
  --pele-font: inherit;
  --pele-radius: var(--cwk-radius-md);
}
.cwl-diagram-svg svg {
  display: block;
  width: auto; height: auto;
  max-width: 100%; max-height: 440px;
  margin: 0 auto;
  font-size: 13px;
}
.cwl-diagram-svg .pele-node rect,
.cwl-diagram-svg .pele-node polygon,
.cwl-diagram-svg .pele-edge path {
  stroke-width: 1.5px;
}
.cwl-diagram-svg .pele-edge-labels {
  font-size: 12px;
  fill: var(--cwk-soft);
}
.cwl-diagram-svg .pele-edge-label rect {
  fill: var(--cwl-panel-tint);
}
.cwl-diagram-svg [data-highlighted="true"] rect,
.cwl-diagram-svg [data-highlighted="true"] polygon,
.cwl-diagram-svg [data-highlighted="true"] circle,
.cwl-diagram-svg [data-highlighted="true"] ellipse,
.cwl-diagram-svg [data-highlighted="true"] path {
  stroke: var(--cwk-accent);
  stroke-width: 1.5px;
}
.cwl-diagram-svg .pele-shape-diam[data-highlighted="true"] polygon {
  fill: var(--cwk-accentSoft);
  stroke: var(--cwk-accent);
  stroke-width: 1.5px;
}
.cwl-diagram-svg .pele-shape-diam[data-highlighted="true"] text {
  fill: var(--cwl-selected-ink);
  font-size: 12px;
}
.cwl-diagram-svg [data-highlighted="true"] .pele-marker { fill: var(--cwk-accent); stroke: var(--cwk-accent); }
.cwl-diagram-svg .pele-node[data-suggested="true"] rect,
.cwl-diagram-svg .pele-node[data-suggested="true"] polygon {
  fill: var(--cwk-successSoft);
  stroke: var(--cwl-dot-ok);
  stroke-width: 1.5px;
  stroke-dasharray: 4 4;
}
.cwl-diagram-svg .pele-node[data-suggested="true"] text {
  fill: var(--cwk-success);
}
.cwl-diagram-svg .pele-edge[data-suggested="true"] path {
  stroke: var(--cwl-dot-ok);
  stroke-width: 1.5px;
  stroke-dasharray: 4 4;
}
.cwl-diagram-svg .pele-edge[data-suggested="true"] .pele-marker {
  fill: var(--cwl-dot-ok);
  stroke: none;
}

/* 选中元素浮动详情条 */
.cwl-diagram-detail {
  position: absolute; top: 12px; left: 12px; right: 12px; z-index: 3;
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 6px 10px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 1px 3px rgba(60, 64, 67, 0.25);
  font-size: 12px;
}
.cwl-diagram-detail-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--cwk-ink); }
.cwl-diagram-detail-label { color: var(--cwk-muted); overflow-wrap: anywhere; }
.cwl-diagram-detail-lines { margin-left: auto; color: var(--cwk-soft); font-size: 11px; white-space: nowrap; }

/* 节点批注锚点图钉 */
.cwl-diagram-dot-slot {
  position: absolute;
  z-index: 2;
  transform: translate(-50%, -50%);
}
.cwl-diagram-dot {
  width: 22px; height: 22px;
  padding: 0;
  border: 0; border-radius: 50% 50% 50% 0;
  background: var(--cwl-dot-warn); color: var(--cwk-surface);
  font: inherit; font-size: 11px; font-weight: 400;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer;
}
.cwl-diagram-dot[data-resolved="true"] { background: var(--cwk-soft); }
.cwl-diagram-dot[aria-pressed="true"] { background: var(--cwk-accent); color: var(--cwk-surface); }
.cwl-diagram-dot:hover { background: color-mix(in srgb, var(--cwl-dot-warn) 84%, var(--cwk-ink)); }
.cwl-diagram-dot:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }

/* 预览区缩略图与提示 */
.cwl-diagram-minimap {
  position: absolute; right: 16px; bottom: 16px;
  width: 120px; height: 80px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 1px 3px rgba(60, 64, 67, 0.3);
  display: flex; align-items: center; justify-content: center;
  pointer-events: none;
}
.cwl-diagram-minimap-vp {
  width: 60px; height: 56px;
  border: 1.5px solid var(--cwk-accent);
  border-radius: var(--cwk-radius-xs);
  background: var(--cwk-accentSoft);
}
.cwl-diagram[data-aside="stack"] .cwl-diagram-minimap { display: none; }
.cwl-diagram-hint {
  position: absolute; left: 16px; right: 16px; bottom: 16px;
  font-size: 12px; color: var(--cwk-soft);
  pointer-events: none;
}

/* 右栏：批注与建议 */
.cwl-diagram-aside {
  width: 329px; flex: none; box-sizing: border-box;
  border-left: 1px solid var(--cwk-borderSoft);
  background: var(--cwk-surface);
  padding: 14px;
  display: flex; flex-direction: column; gap: 12px;
  overflow: auto;
}
.cwl-diagram[data-aside="stack"] .cwl-diagram-aside {
  width: 100%; flex: 0 0 auto; max-height: 36%;
  border-left: 0; border-top: 1px solid var(--cwk-borderSoft);
}
.cwl-diagram-aside-head {
  display: flex; align-items: center; gap: 8px;
}
.cwl-diagram-threads-close {
  margin-left: auto;
  padding: 2px 8px; border: 0; border-radius: var(--cwk-radius-sm);
  background: transparent; color: var(--cwk-soft);
  font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-diagram-threads-close:hover { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-diagram-sugg-diff {
  display: flex; flex-direction: column; gap: 4px;
  padding: 6px 8px; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere;
}
.cwl-diagram-meta { font-size: 12px; color: var(--cwk-soft); }
.cwl-diagram-threads-list {
  display: flex; flex-direction: column; gap: 12px;
}
.cwl-diagram-threads-list:empty { display: none; }

.cwl-diagram-card {
  background: var(--cwk-surface);
  border-radius: var(--cwk-radius-lg);
  box-shadow: 0 1px 3px rgba(60, 64, 67, 0.25);
  padding: 12px 14px;
  display: flex; flex-direction: column; gap: 8px;
}
.cwl-diagram-card[data-highlighted="true"] {
  box-shadow: 0 0 0 2px var(--cwl-dot-warn), 0 2px 6px rgba(60, 64, 67, 0.2);
}
.cwl-diagram-card-head {
  display: flex; align-items: center; gap: 8px;
  font-size: 12px;
}
.cwl-diagram-av {
  width: 22px; height: 22px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 10px; color: var(--cwk-surface);
  background: var(--cwk-accent);
  flex: none;
}
.cwl-diagram-av[data-author="user"] { background: var(--cwk-danger); }
.cwl-diagram-av[data-author="topic"] { background: var(--cwk-accent); }
.cwl-diagram-av[data-author="master"] { background: var(--cwl-model); }
.cwl-diagram-card-author { font-weight: 500; color: var(--cwk-ink); }
.cwl-diagram-card-body { margin: 0; font-size: 13px; line-height: 1.5; color: var(--cwk-ink); overflow-wrap: anywhere; }
.cwl-diagram-card-reply {
  padding-top: 8px; border-top: 1px solid var(--cwl-hairline);
  display: flex; flex-direction: column; gap: 6px;
}
.cwl-diagram-thread-tags { display: flex; flex-wrap: wrap; gap: 4px; }
.cwl-diagram-thread-tags:empty { display: none; }

.cwl-diagram-reply-box { display: flex; flex-direction: column; gap: 8px; }
.cwl-diagram-reply-input {
  width: 100%; box-sizing: border-box;
  border: 0; border-radius: var(--cwk-radius-md);
  background: var(--cwk-surfaceMuted);
  padding: 8px 12px;
  color: var(--cwk-ink);
  font: inherit; font-size: 12px; line-height: 1.5;
}
.cwl-diagram-reply-input::placeholder { color: var(--cwk-soft); opacity: 1; }
.cwl-diagram-reply-input:focus { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }

.cwl-diagram-card-actions {
  display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap;
}
.cwl-diagram-card-btn {
  height: 28px; padding: 0 12px;
  border-radius: var(--cwk-radius-md);
  border: 1px solid var(--cwk-border);
  background: var(--cwk-surface);
  color: var(--cwk-accent);
  font: inherit; font-size: 12px;
  cursor: pointer;
}
.cwl-diagram-card-btn:hover:not(:disabled) { background: var(--cwk-surfaceMuted); }
.cwl-diagram-card-btn-primary {
  border: 0;
  background: var(--cwk-accent);
  color: var(--cwk-surface);
}
.cwl-diagram-card-btn-primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--cwk-accent) 88%, var(--cwk-ink));
}
.cwl-diagram-card-btn:disabled { opacity: 0.45; cursor: default; }

.cwl-diagram-compose-title { margin: 0; color: var(--cwk-muted); font-size: 12px; font-weight: 500; }
.cwl-diagram-compose .cwl-input { width: 100%; box-sizing: border-box; }
.cwl-diagram-compose-actions { display: flex; gap: 6px; }
.cwl-diagram-error-text { margin: 0; color: var(--cwk-danger); font-size: 12px; }
.cwl-diagram-convert-error { margin: 0; padding: 6px 20px; }

/* 暗色模式：卡片阴影加细边框区分层次 */
body[data-ds-dark-theme] .cwl-diagram-card {
  box-shadow: 0 0 0 1px var(--cwk-borderSoft);
}
body[data-ds-dark-theme] .cwl-diagram-card[data-highlighted="true"] {
  box-shadow: 0 0 0 2px var(--cwl-dot-warn);
}
body[data-ds-dark-theme] .cwl-diagram-minimap {
  box-shadow: 0 0 0 1px var(--cwk-borderSoft);
}
`
