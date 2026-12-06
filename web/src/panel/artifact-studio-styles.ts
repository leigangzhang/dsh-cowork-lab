/**
 * Artifact 工作室样式（P6，T-0041）。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 */
export const ARTIFACT_STUDIO_CSS = `
.cwl-studio { display: flex; flex-direction: column; gap: 12px; }
.cwl-studio-head { display: flex; align-items: baseline; gap: 8px; }
.cwl-studio-title { margin: 0; font-size: 16px; font-weight: 500; color: var(--cwk-ink); }
.cwl-studio-count { color: var(--cwk-soft); font-size: 11.5px; }

.cwl-studio-filterbar {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
}
.cwl-studio-kinds {
  display: flex; flex-wrap: wrap; gap: 2px;
  padding: 2px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
}
.cwl-studio-filter {
  height: 26px; padding: 0 10px;
  border: 0; border-radius: var(--cwk-radius-xs);
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; font-weight: 400;
  cursor: pointer;
}
.cwl-studio-filter[aria-pressed="true"] {
  background: var(--cwk-surface);
  color: var(--cwk-accent);
  font-weight: 500;
  box-shadow: 0 0 0 0.5px var(--cwk-border);
}
.cwl-studio-filter:hover:not([aria-pressed="true"]) { color: var(--cwk-ink); }
.cwl-studio-filter:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-studio-pending { background: var(--cwk-surfaceMuted); }
.cwl-studio-pending[aria-pressed="true"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); box-shadow: none; }

.cwl-studio-groups { display: flex; flex-direction: column; gap: 16px; }
.cwl-studio-group-h {
  display: flex; align-items: baseline; gap: 6px;
  margin: 0 0 8px;
  color: var(--cwk-muted); font-size: 12.5px; font-weight: 500;
}
.cwl-studio-group-count { color: var(--cwk-soft); font-weight: 400; }

.cwl-studio-grid {
  display: grid; gap: 12px;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
}
.cwl-studio-card {
  display: flex; flex-direction: column;
  width: 100%; padding: 0; overflow: hidden;
  border: 0; border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-borderSoft);
  color: var(--cwk-ink);
  font: inherit; text-align: left;
  cursor: pointer;
}
.cwl-studio-card:hover {
  box-shadow: 0 0 0 1px var(--cwk-accent), 0 2px 10px color-mix(in srgb, var(--cwk-ink) 10%, transparent);
}
.cwl-studio-card:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }

.cwl-studio-thumb {
  display: flex; align-items: stretch; justify-content: center;
  height: 104px;
  background: var(--cwk-page);
  overflow: hidden;
}
.cwl-studio-md {
  margin: 0; padding: 9px 11px;
  width: 100%; box-sizing: border-box;
  color: var(--cwk-muted);
  font-family: inherit; font-size: 11px; line-height: 1.55;
  white-space: pre-wrap; overflow: hidden;
  mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
}
.cwl-studio-diagram, .cwl-studio-canvas {
  width: 100%; height: 100%;
  box-sizing: border-box;
  padding: 8px;
  margin: auto;
}
.cwl-studio-canvas svg { display: block; width: 100%; height: 100%; }

.cwl-studio-card-body {
  display: flex; flex-direction: column; gap: 5px;
  min-width: 0;
  padding: 9px 11px 11px;
}
.cwl-studio-card-title {
  font-size: 13px; font-weight: 500; line-height: 1.35; color: var(--cwk-ink);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-studio-card-meta { display: flex; align-items: center; gap: 6px; min-width: 0; }
.cwl-studio-task {
  color: var(--cwk-muted); font-size: 11.5px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-studio-card-stats { color: var(--cwk-muted); font-size: 11.5px; }
.cwl-studio-card-time { color: var(--cwk-soft); font-size: 11px; }
.cwl-studio-empty-text { display: inline-block; }
`
