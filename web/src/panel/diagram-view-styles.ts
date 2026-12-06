/**
 * 图表工作项样式（P6，T-0039）。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 * Pele 的 SVG 通过 --pele-* 变量接上同一套 token，选中高亮用 data-highlighted 标记。
 */
export const DIAGRAM_CSS = `
.cwl-work-item-body-diagram { padding: 0; overflow: hidden; display: flex; }
.cwl-diagram { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.cwl-diagram-modes { flex: 0 0 auto; padding: 0 16px; }
.cwl-diagram-body {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column; gap: 10px;
  padding: 12px 16px 20px;
  overflow: hidden;
}
.cwl-diagram-body[data-mode="review"] { overflow: auto; }

.cwl-diagram-error {
  flex: 0 0 auto;
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
  width: 100%; box-sizing: border-box;
  padding: 8px 10px;
  border: 0; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-dangerSoft); color: var(--cwk-danger);
  font: inherit; font-size: 12px; line-height: 1.5; text-align: left;
  cursor: pointer;
}
.cwl-diagram-error:hover { background: color-mix(in srgb, var(--cwk-danger) 14%, var(--cwk-dangerSoft)); }
.cwl-diagram-error:focus-visible { outline: 2px solid var(--cwk-danger); outline-offset: 2px; }
.cwl-diagram-error-title { font-weight: 500; }
.cwl-diagram-error-message { color: var(--cwk-muted); overflow-wrap: anywhere; }

.cwl-diagram-detail {
  flex: 0 0 auto;
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 6px 10px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  font-size: 12px;
}
.cwl-diagram-detail-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--cwk-ink); }
.cwl-diagram-detail-label { color: var(--cwk-muted); overflow-wrap: anywhere; }
.cwl-diagram-detail-lines { margin-left: auto; color: var(--cwk-soft); font-size: 11.5px; white-space: nowrap; }

.cwl-diagram-panes { flex: 1; min-height: 0; display: grid; gap: 12px; }
.cwl-diagram-panes[hidden] { display: none; }
.cwl-diagram[data-mode="split"] .cwl-diagram-panes { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.cwl-diagram[data-mode="preview"] .cwl-diagram-panes,
.cwl-diagram[data-mode="source"] .cwl-diagram-panes { grid-template-columns: minmax(0, 1fr); }

.cwl-diagram-pane {
  min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  overflow: hidden;
}
.cwl-diagram-pane[hidden] { display: none; }
.cwl-diagram-pane-h {
  flex: 0 0 auto;
  padding: 6px 10px;
  border-bottom: 0.5px solid var(--cwk-borderSoft);
  color: var(--cwk-soft); font-size: 11px;
}
/* T-0050：源码编辑的保存栏；和编辑器一起放在源码 pane 底部。 */
.cwl-diagram-src-bar {
  flex: 0 0 auto;
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  padding: 6px 8px;
  border-top: 0.5px solid var(--cwk-borderSoft);
  background: var(--cwk-surface);
}
.cwl-diagram-src-status { color: var(--cwk-soft); font-size: 11.5px; }
.cwl-diagram-src-status[data-state="dirty"] { color: var(--cwk-warn); }
.cwl-diagram-src-status[data-state="saved"] { color: var(--cwk-success); }
.cwl-btn.cwl-diagram-src-save { margin-left: auto; height: 26px; padding: 0 10px; font-size: 12px; }
.cwl-btn.cwl-diagram-src-discard { height: 26px; padding: 0 10px; font-size: 12px; }
.cwl-diagram-src-warn { flex: 1 1 100%; color: var(--cwk-warn); font-size: 11.5px; line-height: 1.5; }
.cwl-diagram-src-error {
  flex: 0 0 auto;
  margin: 0; padding: 4px 8px 8px;
  background: var(--cwk-surface);
  color: var(--cwk-danger); font-size: 12px; line-height: 1.5;
}
.cwl-diagram-preview { flex: 1; min-height: 0; overflow: hidden; padding: 10px; display: flex; }
.cwl-diagram-preview[data-stale="true"] .cwl-diagram-svg { opacity: 0.5; }
.cwl-diagram-canvas {
  position: relative;
  flex: 1; min-width: 0; min-height: 0;
  display: flex; align-items: center; justify-content: center;
}
.cwl-diagram-svg {
  position: relative;
  width: 100%; height: 100%;
  display: flex; align-items: center; justify-content: center;
  min-height: 0;
  --pele-bg: var(--cwk-surface);
  --pele-fg: var(--cwk-ink);
  --pele-muted: var(--cwk-muted);
  --pele-line: var(--cwk-muted);
  --pele-surface: var(--cwk-surface);
  --pele-surface-alt: var(--cwk-surfaceMuted);
  --pele-border: var(--cwk-border);
  --pele-accent: var(--cwk-accent);
  --pele-font: inherit;
  --pele-radius: var(--cwk-radius-sm);
}
.cwl-diagram-svg svg {
  display: block;
  width: auto; height: auto;
  max-width: 100%; max-height: 100%;
  margin: 0 auto;
}
.cwl-diagram-svg [data-highlighted="true"] rect,
.cwl-diagram-svg [data-highlighted="true"] polygon,
.cwl-diagram-svg [data-highlighted="true"] circle,
.cwl-diagram-svg [data-highlighted="true"] ellipse,
.cwl-diagram-svg [data-highlighted="true"] path {
  stroke: var(--cwk-accent);
  stroke-width: 2px;
}
.cwl-diagram-svg [data-highlighted="true"] .pele-marker { fill: var(--cwk-accent); stroke: var(--cwk-accent); }

.cwl-diagram-dot-slot {
  position: absolute;
  z-index: 2;
  transform: translate(-50%, -50%);
}
.cwl-diagram-dot {
  width: 18px; height: 18px;
  padding: 0;
  border: 0; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-warn); color: var(--cwk-surface);
  font: inherit; font-size: 10px; font-weight: 500;
  box-shadow: 0 0 0 2px var(--cwk-surface);
  cursor: pointer;
}
.cwl-diagram-dot[data-resolved="true"] { background: var(--cwk-soft); }
.cwl-diagram-dot[aria-pressed="true"] { background: var(--cwk-accent); color: var(--cwk-surface); }
.cwl-diagram-dot:hover { background: color-mix(in srgb, var(--cwk-warn) 82%, var(--cwk-ink)); }
.cwl-diagram-dot:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }

.cwl-diagram-threads {
  flex: 0 0 auto;
  max-height: 45%;
  overflow: auto;
  padding: 10px 12px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
}
.cwl-diagram-threads-h { display: flex; align-items: baseline; gap: 8px; margin: 0; }
.cwl-diagram-threads-title { font-size: 12.5px; font-weight: 500; color: var(--cwk-ink); }
.cwl-diagram-threads-close { margin-left: auto; }
.cwl-diagram-thread { margin-top: 8px; padding-top: 8px; border-top: 0.5px solid var(--cwk-borderSoft); }
.cwl-diagram-thread:first-of-type { margin-top: 4px; padding-top: 0; border-top: 0; }
.cwl-diagram-thread .cwl-anno-comment + .cwl-anno-comment { margin-top: 6px; }
.cwl-diagram-thread .cwl-anno-actions { margin-top: 8px; }
.cwl-diagram-thread .cwl-input { width: 100%; box-sizing: border-box; margin-top: 6px; }
.cwl-diagram-thread-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.cwl-diagram-thread-tags:empty { display: none; }

.cwl-diagram-compose {
  flex: 0 0 auto;
  display: flex; flex-direction: column; gap: 8px;
  padding: 10px 12px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
}
.cwl-diagram-compose-title { margin: 0; color: var(--cwk-muted); font-size: 12px; font-weight: 500; }
.cwl-diagram-compose .cwl-input { width: 100%; box-sizing: border-box; }
.cwl-diagram-compose-actions { display: flex; gap: 6px; }
.cwl-diagram-error-text { margin: 0; color: var(--cwk-danger); font-size: 12px; }

.cwl-diagram-review { flex: 1; min-height: 0; overflow: auto; }
.cwl-diagram-source { flex: 1; min-height: 0; }
.cwl-diagram-source .cm-editor { height: 100%; }
.cwl-diagram-source .cm-scroller { overflow: auto; }
.cwl-diagram-src-hl { background: color-mix(in srgb, var(--cwk-accent) 14%, transparent); }
.cwl-diagram-modes { align-items: center; }
.cwl-btn.cwl-diagram-convert { margin-left: auto; height: 28px; }
.cwl-diagram-convert-error { margin: 0; padding: 6px 16px; }
`
