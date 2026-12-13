/**
 * Artifact 工作室样式（P6 补充，T-0044）。颜色只用 var(--cwk-*) 与 var(--cwl-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 */
export const ARTIFACT_STUDIO_CSS = `
.cwl-main-body:has(> .cwl-studio) { padding: 0; display: flex; flex-direction: column; overflow: hidden; }
.cwl-studio {
  display: flex; flex-direction: column; flex: 1 1 0; gap: 0;
  min-width: 0; min-height: 0; height: 100%; overflow: hidden; box-sizing: border-box;
  line-height: 1.5;
  container-type: inline-size;
}
.cwl-studio[data-dragging="true"] { outline: 2px dashed var(--cwk-accent); outline-offset: -2px; border-radius: var(--cwk-radius-md); }

.cwl-studio-head {
  flex-shrink: 0;
  display: flex; align-items: center; justify-content: space-between;
  gap: 10px; flex-wrap: wrap; padding: 16px 20px 4px;
}
.cwl-studio-heading { display: flex; align-items: center; gap: 10px; min-width: 0; }
.cwl-studio-title { margin: 0; font-size: 18px; font-weight: 500; line-height: 1.5; color: var(--cwk-ink); }
.cwl-studio-count { color: var(--cwk-soft); font-size: 12px; line-height: 1.5; white-space: nowrap; }
.cwl-studio-tools { display: flex; align-items: stretch; gap: 8px; flex-wrap: wrap; margin-left: auto; }
.cwl-studio-viewtoggle {
  display: inline-flex; box-sizing: border-box;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-sm);
  overflow: hidden; background: var(--cwk-surface);
}
.cwl-studio-viewbtn {
  display: inline-flex; align-items: flex-start;
  padding: 4px 10px;
  border: 0; border-radius: 0;
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5; white-space: nowrap; cursor: pointer;
}
.cwl-studio-viewbtn:hover:not([aria-pressed="true"]) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-studio-viewbtn[aria-pressed="true"] {
  background: var(--cwl-selected); color: var(--cwl-selected-ink);
  font-weight: 400; box-shadow: none;
}
.cwl-studio-viewbtn:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }
.cwl-btn.cwl-studio-add {
  height: 32px; padding: 0 14px;
  border-radius: var(--cwk-radius-md);
  background: var(--cwk-accent); color: var(--cwk-surface);
  font: inherit; font-size: 13px; font-weight: 400; line-height: 1.5;
}

.cwl-studio-filterbar {
  flex-shrink: 0;
  display: flex; align-items: center; justify-content: flex-start;
  gap: 6px; padding: 8px 20px 0; flex-wrap: wrap;
}
.cwl-studio-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

/* 未加 .cwl-studio 前缀的规则保留给 activity-stream 与 work-item-list 复用。 */
.cwl-studio-chip {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 12px;
  border: 0; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-muted);
  box-shadow: 0 0 0 0.5px var(--cwk-border);
  font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-studio-chip:hover { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-studio-chip[aria-pressed="true"] {
  background: var(--cwk-accentSoft); color: var(--cwk-accent);
  box-shadow: none; font-weight: 500;
}
.cwl-studio-chip:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-studio-chip-count { color: var(--cwk-soft); font-size: 11px; }
.cwl-studio-chip[aria-pressed="true"] .cwl-studio-chip-count { color: var(--cwk-accent); }

/* 工作室自身筛选条严格按 Studio 设计稿（1px 边框、#d3e3fd / #0b3f9e 选中态、12px 计数）。 */
.cwl-studio .cwl-studio-chip {
  gap: 0; height: 28px; padding: 0 10px;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-muted);
  box-shadow: none; font-size: 12px; font-weight: 400; line-height: 1.5; white-space: nowrap;
}
.cwl-studio .cwl-studio-chip:hover:not([aria-pressed="true"]) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-studio .cwl-studio-chip[aria-pressed="true"] {
  border-color: var(--cwl-selected); background: var(--cwl-selected); color: var(--cwl-selected-ink);
  box-shadow: none; font-weight: 400;
}
.cwl-studio .cwl-studio-chip-count { color: inherit; font-size: 12px; }
.cwl-studio .cwl-studio-chip[aria-pressed="true"] .cwl-studio-chip-count { color: inherit; }

.cwl-studio-grid {
  flex: 1 1 0; min-height: 0; overflow-y: auto;
  margin-top: 12px; padding: 16px 20px;
  background: var(--cwl-panel-tint);
  display: grid; gap: 14px; align-content: start;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: max-content;
}
.cwl-studio-stage {
  flex: 1 1 0; min-height: 0; overflow-y: auto;
  margin-top: 12px; padding: 16px 20px;
  background: var(--cwl-panel-tint);
}
.cwl-studio-stage .cwl-empty { background: var(--cwk-surface); }

.cwl-studio-card {
  display: flex; flex-direction: column;
  min-width: 0; overflow: hidden;
  border-radius: var(--cwk-radius-lg);
  background: var(--cwk-surface);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--cwk-ink) 16%, transparent);
}
.cwl-studio-card:hover { box-shadow: 0 1px 3px color-mix(in srgb, var(--cwk-ink) 20%, transparent); }

.cwl-studio-thumb {
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; height: 112px; box-sizing: border-box;
  overflow: hidden;
}
.cwl-studio-thumb[data-category="work-item"] { padding: 10px; background: var(--cwk-page); }
.cwl-studio-thumb[data-category="report"] { background: var(--cwk-accentSoft); }
.cwl-studio-thumb[data-category="report"][data-subtype="重规划"] { background: var(--cwk-warnSoft); }
.cwl-studio-thumb[data-category="decision"] { background: var(--cwl-model-soft); }
.cwl-studio-thumb[data-category="output"] { background: var(--cwk-successSoft); }
.cwl-studio-thumb[data-category="input"] { background: var(--cwk-surfaceMuted); }

.cwl-studio-md { margin: 0; color: var(--cwk-muted); font-size: 11px; }
.cwl-studio-doc {
  align-self: flex-start;
  width: 100%; height: 100%; box-sizing: border-box; overflow: hidden;
  padding: 2px 6px; zoom: 0.7; pointer-events: none; text-align: left;
  mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
}
.cwl-studio-doc .cwl-md h1, .cwl-studio-doc .cwl-md h2, .cwl-studio-doc .cwl-md h3 { margin: 0 0 4px; }
.cwl-studio-doc .cwl-md p, .cwl-studio-doc .cwl-md ul, .cwl-studio-doc .cwl-md ol { margin-top: 0; margin-bottom: 4px; }
.cwl-studio-search {
  width: 180px; height: 32px; box-sizing: border-box; padding: 0 10px;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-ink);
  font: inherit; font-size: 12px;
}
.cwl-studio-search:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -1px; }
.cwl-studio-diagram, .cwl-studio-canvas { width: 100%; height: 100%; box-sizing: border-box; margin: auto; }
.cwl-studio-canvas svg { display: block; width: 100%; height: 100%; }
/* 图表缩略图按可读比例从顶部画起，放不下的部分淡出（和文档缩略图一致）；宽图靠 Pele 自带的 max-width 收窄。 */
.cwl-studio-diagram {
  display: flex; justify-content: center; align-items: flex-start; overflow: hidden;
  mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
}
.cwl-studio-diagram svg { display: block; flex-shrink: 0; zoom: 0.6; }

.cwl-studio-report-bars { width: 120px; display: flex; flex-direction: column; gap: 6px; }
.cwl-studio-report-bar { height: 6px; border-radius: 3px; background: var(--cwl-selected); }
.cwl-studio-report-bar-1 { width: 70%; background: var(--cwl-bar-run); }
.cwl-studio-report-bar-3 { width: 85%; }
.cwl-studio-report-blocks { display: flex; gap: 4px; }
.cwl-studio-report-block { flex: 1; height: 18px; border-radius: var(--cwk-radius-xs); background: var(--cwl-bar-done); }
.cwl-studio-report-block[data-tone="warn"] { background: var(--cwl-bar-wait); }

.cwl-studio-replan { display: flex; align-items: center; gap: 6px; }
.cwl-studio-replan-node {
  width: 30px; height: 30px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 1px var(--cwl-bar-wait);
}
.cwl-studio-replan-line { width: 18px; height: 2px; background: var(--cwk-warn); }

.cwl-studio-quote { color: var(--cwl-model); font-size: 28px; line-height: 1.5; font-weight: 400; }
.cwl-studio-file {
  display: inline-flex; align-items: center; justify-content: center;
  max-width: calc(100% - 24px); padding: 6px 12px;
  box-sizing: border-box; overflow: hidden;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-muted);
  box-shadow: 0 0 0 1px var(--cwl-node-queued-border);
  font-size: 12px; line-height: 1.5; white-space: nowrap; text-overflow: ellipsis;
}
.cwl-studio-file[data-tone="success"] {
  font-family: ui-monospace, Menlo, monospace; font-size: 13px;
  color: var(--cwk-success); box-shadow: 0 0 0 1px var(--cwl-bar-done);
}

.cwl-studio-card-body {
  display: flex; flex-direction: column; gap: 4px;
  min-width: 0; flex: 1;
  padding: 10px 14px 12px;
}
.cwl-studio-card-meta { display: flex; align-items: center; gap: 8px; min-width: 0; }
.cwl-studio-card-meta .cwl-chip {
  height: 22px; padding: 0 8px;
  border-radius: var(--cwk-radius-sm);
  font-size: 11px; font-weight: 400; white-space: nowrap;
}
.cwl-studio-card-meta .cwl-chip[data-tone="accent"] { background: var(--cwk-accentSoft); color: var(--cwl-selected-ink); }
.cwl-studio-card-meta .cwl-chip[data-tone="warn"] { background: var(--cwk-warnSoft); color: var(--cwl-warn-ink); }
.cwl-studio-card-meta .cwl-chip[data-tone="model"] { background: var(--cwl-model-soft); color: var(--cwl-model); }
.cwl-studio-card-meta .cwl-chip[data-tone="ok"] { background: var(--cwk-successSoft); color: var(--cwk-success); }
.cwl-studio-card-meta .cwl-chip[data-tone="neutral"] { background: var(--cwk-surfaceMuted); color: var(--cwk-muted); }

.cwl-studio-time { margin-left: auto; color: var(--cwk-soft); font-size: 12px; line-height: 1.5; white-space: nowrap; }
.cwl-studio-card-title {
  margin: 0;
  font-size: 13px; font-weight: 500; line-height: 1.5; color: var(--cwk-ink);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-studio-card-subtitle {
  margin: 0; min-height: 0;
  color: var(--cwk-soft); font-size: 12px; line-height: 1.5;
}
.cwl-studio-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding-top: 6px; margin-top: auto; }
.cwl-studio-action {
  border: 0; padding: 0;
  background: transparent; color: var(--cwk-accent);
  font: inherit; font-size: 12px; line-height: 1.5; cursor: pointer;
}
.cwl-studio-action:hover { color: var(--cwl-selected-ink); text-decoration: underline; }
.cwl-studio-action:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; border-radius: var(--cwk-radius-xs); }
.cwl-studio-danger { color: var(--cwk-danger); }
.cwl-studio-danger:hover { color: var(--cwk-danger); }

.cwl-studio-list {
  flex: 1 1 0; min-height: 0; overflow-y: auto;
  margin-top: 12px; padding: 16px 20px;
  background: var(--cwl-panel-tint);
  display: flex; flex-direction: column;
}
.cwl-studio-list .cwl-studio-card {
  display: grid; flex-shrink: 0; align-items: center; column-gap: 12px;
  grid-template-columns: 24px minmax(0, 2fr) 112px minmax(0, 3fr) 40px 176px;
  min-height: 40px; padding: 0 12px;
  border-radius: 0; box-shadow: none; border-bottom: 1px solid var(--cwk-borderSoft);
}
.cwl-studio-list .cwl-studio-card:first-child { border-radius: var(--cwk-radius-md) var(--cwk-radius-md) 0 0; }
.cwl-studio-list .cwl-studio-card:last-child { border-radius: 0 0 var(--cwk-radius-md) var(--cwk-radius-md); border-bottom: 0; }
.cwl-studio-list .cwl-studio-card:only-child { border-radius: var(--cwk-radius-md); }
.cwl-studio-list .cwl-studio-card:hover { background: var(--cwk-surfaceMuted); box-shadow: none; }
.cwl-studio-list .cwl-studio-thumb {
  grid-column: 1; grid-row: 1; width: 24px; height: 24px; border-radius: var(--cwk-radius-xs);
}
.cwl-studio-list .cwl-studio-thumb[data-category] { padding: 0; }
.cwl-studio-list .cwl-studio-thumb[data-category="work-item"] { background: var(--cwk-surfaceMuted); color: var(--cwk-muted); }
.cwl-studio-list .cwl-studio-thumb[data-category="report"] { color: var(--cwl-selected-ink); }
.cwl-studio-list .cwl-studio-thumb[data-subtype="重规划"] { color: var(--cwl-warn-ink); }
.cwl-studio-list .cwl-studio-thumb[data-category="decision"] { color: var(--cwl-model); }
.cwl-studio-list .cwl-studio-thumb[data-category="output"] { color: var(--cwk-success); }
.cwl-studio-list .cwl-studio-thumb[data-category="input"] { color: var(--cwk-muted); }
.cwl-studio-list .cwl-studio-card-body, .cwl-studio-list .cwl-studio-card-meta { display: contents; }
.cwl-studio-list .cwl-studio-card-title { grid-column: 2; grid-row: 1; min-width: 0; }
.cwl-studio-list .cwl-studio-card-meta .cwl-chip { grid-column: 3; grid-row: 1; justify-self: start; max-width: 100%; overflow: hidden; }
.cwl-studio-list .cwl-studio-card-subtitle {
  grid-column: 4; grid-row: 1; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-studio-list .cwl-studio-time { grid-column: 5; grid-row: 1; margin: 0; }
.cwl-studio-list .cwl-studio-actions {
  grid-column: 6; grid-row: 1; flex-wrap: nowrap; justify-content: flex-end;
  gap: 12px; margin: 0; padding: 0; white-space: nowrap;
}
.cwl-studio-list .cwl-studio-edit { grid-column: 2 / -1; grid-row: 2; margin: 4px 0 10px; }

.cwl-studio-form {
  display: grid; gap: 10px 12px;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  padding: 14px;
  border-radius: var(--cwk-radius-md);
  background: var(--cwk-surfaceMuted);
}
.cwl-studio > .cwl-studio-form { flex-shrink: 0; margin: 12px 20px 0; }
.cwl-studio-form-row { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cwl-studio-form-label { color: var(--cwk-muted); font-size: 12px; }
.cwl-studio-segments { display: flex; padding: 2px; border-radius: var(--cwk-radius-sm); background: var(--cwk-surface); }
.cwl-studio-segment {
  height: 24px; padding: 0 10px;
  border: 0; border-radius: var(--cwk-radius-xs);
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-studio-segment[aria-pressed="true"] { background: var(--cwl-selected); color: var(--cwl-selected-ink); font-weight: 500; }
.cwl-studio-segment:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-studio-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--cwk-muted); }
.cwl-studio-form .cwl-input { background: var(--cwk-surface); box-shadow: inset 0 0 0 1px var(--cwk-borderSoft); }
.cwl-studio-form-actions { grid-column: 1 / -1; display: flex; gap: 8px; }
.cwl-studio-error { grid-column: 1 / -1; margin: 0; color: var(--cwk-danger); font-size: 12px; }
.cwl-studio > .cwl-studio-error { flex-shrink: 0; margin: 10px 20px 0; }

.cwl-studio-preview {
  display: flex; flex-direction: column; gap: 4px;
  padding: 12px 14px;
  border-radius: var(--cwk-radius-md);
  background: var(--cwk-surfaceMuted);
}
.cwl-studio > .cwl-studio-preview { flex-shrink: 0; margin: 12px 20px 0; }
.cwl-studio-preview-head { display: flex; align-items: center; gap: 8px; }
.cwl-studio-preview-title { font-weight: 500; color: var(--cwk-ink); }
.cwl-studio-preview-head .cwl-studio-action { margin-left: auto; }
.cwl-studio-preview-location { margin: 0; color: var(--cwk-muted); font-size: 12px; word-break: break-all; }
.cwl-studio-preview-note { margin: 0; color: var(--cwk-soft); font-size: 11px; }

.cwl-studio-foot {
  flex-shrink: 0;
  margin-top: 0; padding: 8px 20px;
  background: var(--cwl-panel-tint);
  color: var(--cwk-soft); font-size: 12px; line-height: 1.5;
}
.cwl-studio-empty-text { display: inline-block; }
/* T-0048：资料卡就地编辑，一列排。 */
.cwl-studio-form.cwl-studio-edit { grid-template-columns: minmax(0, 1fr); padding: 10px; gap: 8px; }
.cwl-studio-edit .cwl-studio-error { margin: 0; }

@container (max-width: 720px) {
  .cwl-studio-list .cwl-studio-card { grid-template-columns: 24px minmax(0, 1fr) 112px 40px 176px; }
  .cwl-studio-list .cwl-studio-card-subtitle { display: none; }
  .cwl-studio-list .cwl-studio-time { grid-column: 4; }
  .cwl-studio-list .cwl-studio-actions { grid-column: 5; }
  .cwl-studio-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 480px) {
  .cwl-studio-search { width: 140px; }
  .cwl-studio-list .cwl-studio-card { grid-template-columns: 24px minmax(0, 1fr) auto; column-gap: 8px; padding: 0 8px; }
  .cwl-studio-list .cwl-studio-card-meta .cwl-chip, .cwl-studio-list .cwl-studio-time { display: none; }
  .cwl-studio-list .cwl-studio-actions { grid-column: 3; gap: 8px; }
  .cwl-studio-grid { grid-template-columns: minmax(0, 1fr); }
}

/* 搜索框在筛选行右侧空白处；行里放不下时换行靠右。 */
.cwl-studio-filterbar { flex-wrap: wrap; row-gap: 8px; }
.cwl-studio-filterbar .cwl-studio-search { margin-left: auto; }

/* 窄栏：每一行都左右对齐到边，类别单行左右滑动，搜索框占满一行。 */
@container (max-width: 560px) {
  .cwl-studio-tools { width: 100%; margin-left: 0; justify-content: space-between; flex-wrap: nowrap; }
  .cwl-studio-chips { flex: 1 0 100%; min-width: 0; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: thin; }
  .cwl-studio-chips > * { flex: none; }
  .cwl-studio-filterbar .cwl-studio-search { flex: 1 0 100%; width: 100%; margin-left: 0; }
}

/* 添加资料弹窗（版式参照 Office 插入本地文件）。 */
.cwl-add-dialog {
  border: 0; padding: 0; width: min(620px, 92vw); border-radius: var(--cwk-radius-lg);
  background: var(--cwk-surface); color: var(--cwk-ink); font-size: 13px;
  box-shadow: 0 8px 32px color-mix(in srgb, var(--cwk-ink) 30%, transparent);
}
.cwl-add-dialog::backdrop { background: color-mix(in srgb, var(--cwk-ink) 40%, transparent); }
.cwl-add-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--cwk-borderSoft); }
.cwl-add-head h3 { margin: 0; font-size: 15px; font-weight: 500; }
.cwl-add-x { border: 0; background: transparent; color: var(--cwk-soft); cursor: pointer; font: inherit; padding: 2px 6px; border-radius: var(--cwk-radius-sm); }
.cwl-add-x:hover { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-add-body { display: grid; grid-template-columns: 120px minmax(0, 1fr); min-height: 260px; }
.cwl-add-nav { display: flex; flex-direction: column; gap: 2px; padding: 10px 8px; background: var(--cwl-panel-tint); }
.cwl-add-navbtn { border: 0; background: transparent; text-align: left; padding: 8px 10px; border-radius: var(--cwk-radius-sm); font: inherit; color: var(--cwk-ink); cursor: pointer; }
.cwl-add-navbtn[aria-pressed="true"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); }
.cwl-add-pane { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; min-width: 0; }
.cwl-add-drop {
  display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 22px 12px; color: var(--cwk-soft);
  border: 1px dashed var(--cwk-border); border-radius: var(--cwk-radius-md);
}
.cwl-add-drop[data-over] { border-color: var(--cwk-accent); background: var(--cwk-accentSoft); }
.cwl-add-files { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 12px; }
.cwl-add-files th { text-align: left; font-weight: 500; color: var(--cwk-soft); padding: 4px 6px; border-bottom: 1px solid var(--cwk-borderSoft); }
.cwl-add-files th:nth-child(2) { width: 64px; }
.cwl-add-files th:nth-child(3) { width: 76px; }
.cwl-add-files th:nth-child(4) { width: 34px; }
.cwl-add-files td { padding: 5px 6px; border-bottom: 1px solid var(--cwk-borderSoft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-add-files td.cwl-add-none { color: var(--cwk-soft); text-align: center; }
.cwl-add-foot { display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--cwk-borderSoft); }
.cwl-add-spacer { margin-left: auto; }
`