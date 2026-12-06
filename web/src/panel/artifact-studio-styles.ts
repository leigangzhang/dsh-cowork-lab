/**
 * Artifact 工作室样式（P6 补充，T-0044）。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 */
export const ARTIFACT_STUDIO_CSS = `
.cwl-studio { display: flex; flex-direction: column; gap: 14px; min-height: 100%; box-sizing: border-box; }
.cwl-studio[data-dragging="true"] { outline: 2px dashed var(--cwk-accent); outline-offset: 4px; border-radius: var(--cwk-radius-md); }

.cwl-studio-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.cwl-studio-heading { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.cwl-studio-title { margin: 0; font-size: 20px; font-weight: 500; color: var(--cwk-ink); }
.cwl-studio-count { color: var(--cwk-soft); font-size: 12px; white-space: nowrap; }
.cwl-studio-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.cwl-studio-viewtoggle {
  display: flex; padding: 2px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
}
.cwl-studio-viewbtn {
  height: 28px; padding: 0 12px;
  border: 0; border-radius: var(--cwk-radius-xs);
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12.5px; cursor: pointer;
}
.cwl-studio-viewbtn:hover:not([aria-pressed="true"]) { color: var(--cwk-ink); }
.cwl-studio-viewbtn[aria-pressed="true"] {
  background: var(--cwk-surface); color: var(--cwk-ink);
  font-weight: 500; box-shadow: 0 0 0 0.5px var(--cwk-border);
}
.cwl-studio-viewbtn:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-studio-add { height: 30px; }

.cwl-studio-filterbar {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px 20px; flex-wrap: wrap;
}
.cwl-studio-chips, .cwl-studio-sources { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.cwl-studio-source-label { color: var(--cwk-muted); font-size: 12px; margin-right: 2px; }
.cwl-studio-chip {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 12px;
  border: 0; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-muted);
  box-shadow: 0 0 0 0.5px var(--cwk-border);
  font: inherit; font-size: 12.5px; cursor: pointer;
}
.cwl-studio-chip:hover { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-studio-chip[aria-pressed="true"] {
  background: var(--cwk-accentSoft); color: var(--cwk-accent);
  box-shadow: none; font-weight: 500;
}
.cwl-studio-chip:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-studio-chip-count { color: var(--cwk-soft); font-size: 11.5px; }
.cwl-studio-chip[aria-pressed="true"] .cwl-studio-chip-count { color: var(--cwk-accent); }

.cwl-studio-grid {
  display: grid; gap: 14px;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}
.cwl-studio-card {
  display: flex; flex-direction: column;
  min-width: 0; overflow: hidden;
  border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-borderSoft);
}
.cwl-studio-card:hover { box-shadow: 0 0 0 1px var(--cwk-border); }

.cwl-studio-thumb {
  display: flex; align-items: center; justify-content: center;
  height: 124px; padding: 10px; box-sizing: border-box;
  overflow: hidden;
}
.cwl-studio-thumb[data-category="report"] { background: var(--cwk-accentSoft); }
.cwl-studio-thumb[data-category="decision"] { background: var(--cwk-modelSoft); }
.cwl-studio-thumb[data-category="work-item"] { background: var(--cwk-page); }
.cwl-studio-thumb[data-category="output"] { background: var(--cwk-successSoft); }
.cwl-studio-thumb[data-category="input"] { background: var(--cwk-surfaceMuted); }

.cwl-studio-md {
  margin: 0; padding: 2px 4px;
  width: 100%; box-sizing: border-box;
  color: var(--cwk-muted);
  font-family: inherit; font-size: 11px; line-height: 1.55;
  white-space: pre-wrap; overflow: hidden;
  mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, var(--cwk-ink) 72%, transparent 100%);
}
.cwl-studio-diagram, .cwl-studio-canvas { width: 100%; height: 100%; box-sizing: border-box; margin: auto; }
.cwl-studio-canvas svg { display: block; width: 100%; height: 100%; }

.cwl-studio-report { width: 100%; height: 100%; max-height: 96px; }
.cwl-studio-report rect { fill: var(--cwk-surface); stroke: var(--cwk-accent); stroke-width: 1.5; }
.cwl-studio-report path { fill: none; stroke: var(--cwk-accent); stroke-width: 1.5; }

.cwl-studio-quote { color: var(--cwk-model); font-size: 44px; line-height: 1; font-weight: 500; }
.cwl-studio-file {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 96px; max-width: 100%; height: 54px; padding: 0 16px;
  box-sizing: border-box; overflow: hidden;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-ink);
  box-shadow: 0 0 0 0.5px var(--cwk-border);
  font-size: 12.5px; white-space: nowrap; text-overflow: ellipsis;
}
.cwl-studio-file[data-tone="success"] {
  color: var(--cwk-success); box-shadow: 0 0 0 0.5px var(--cwk-success);
}

.cwl-studio-card-body {
  display: flex; flex-direction: column; gap: 6px;
  min-width: 0; flex: 1;
  padding: 10px 12px 12px;
}
.cwl-studio-card-meta { display: flex; align-items: center; gap: 8px; min-width: 0; }
.cwl-studio-time { margin-left: auto; color: var(--cwk-soft); font-size: 11.5px; white-space: nowrap; }
.cwl-studio-card-title {
  margin: 0;
  font-size: 13.5px; font-weight: 500; line-height: 1.35; color: var(--cwk-ink);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-studio-card-subtitle {
  margin: 0; min-height: 32px;
  color: var(--cwk-muted); font-size: 12px; line-height: 1.45;
}
.cwl-studio-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; margin-top: auto; }
.cwl-studio-action {
  border: 0; padding: 3px 6px 3px 0;
  background: transparent; color: var(--cwk-accent);
  font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-studio-action:hover { text-decoration: underline; }
.cwl-studio-action:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; border-radius: var(--cwk-radius-xs); }
.cwl-studio-danger { color: var(--cwk-danger); }

.cwl-studio-list { display: flex; flex-direction: column; gap: 8px; }
.cwl-studio-list .cwl-studio-card { flex-direction: row; align-items: stretch; }
.cwl-studio-list .cwl-studio-thumb { width: 132px; height: auto; min-height: 82px; flex-shrink: 0; padding: 8px; }
.cwl-studio-list .cwl-studio-card-body { padding: 9px 12px 10px; }
.cwl-studio-list .cwl-studio-card-subtitle { min-height: 0; }

.cwl-studio-form {
  display: grid; gap: 10px 12px;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  padding: 14px;
  border-radius: var(--cwk-radius-md);
  background: var(--cwk-surfaceMuted);
}
.cwl-studio-form-row { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cwl-studio-form-label { color: var(--cwk-muted); font-size: 12px; }
.cwl-studio-segments { display: flex; padding: 2px; border-radius: var(--cwk-radius-sm); background: var(--cwk-surface); }
.cwl-studio-segment {
  height: 24px; padding: 0 10px;
  border: 0; border-radius: var(--cwk-radius-xs);
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-studio-segment[aria-pressed="true"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); font-weight: 500; }
.cwl-studio-segment:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-studio-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--cwk-muted); }
.cwl-studio-form-actions { grid-column: 1 / -1; display: flex; gap: 8px; }
.cwl-studio-error { grid-column: 1 / -1; margin: 0; color: var(--cwk-danger); font-size: 12px; }

.cwl-studio-preview {
  display: flex; flex-direction: column; gap: 4px;
  padding: 12px 14px;
  border-radius: var(--cwk-radius-md);
  background: var(--cwk-surfaceMuted);
}
.cwl-studio-preview-head { display: flex; align-items: center; gap: 8px; }
.cwl-studio-preview-title { font-weight: 500; color: var(--cwk-ink); }
.cwl-studio-preview-head .cwl-studio-action { margin-left: auto; }
.cwl-studio-preview-location { margin: 0; color: var(--cwk-muted); font-size: 12px; word-break: break-all; }
.cwl-studio-preview-note { margin: 0; color: var(--cwk-soft); font-size: 11.5px; }

.cwl-studio-foot { margin-top: auto; padding-top: 10px; color: var(--cwk-soft); font-size: 11.5px; }
.cwl-studio-empty-text { display: inline-block; }
/* T-0048：资料卡就地编辑，一列排。 */
.cwl-studio-form.cwl-studio-edit { grid-template-columns: minmax(0, 1fr); padding: 10px; gap: 8px; }
.cwl-studio-edit .cwl-studio-error { margin: 0; }
`
