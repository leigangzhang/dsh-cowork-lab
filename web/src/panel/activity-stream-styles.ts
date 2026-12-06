/**
 * 活动流（T-0046）样式。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 * 类别 Chip 复用 .cwl-studio-chip；底部说明与「更早」框复用工作项列表的 .cwl-wil-foot / .cwl-wil-done。
 */
export const ACTIVITY_STREAM_CSS = `
.cwl-panel-body:has(> .cwl-act) { padding: 0; display: flex; }
.cwl-act { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.cwl-act-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 14px 4px; }
.cwl-act-title { margin: 0; display: flex; align-items: center; gap: 10px; color: var(--cwk-ink); font-size: 14px; font-weight: 500; }
.cwl-act-live { display: inline-flex; align-items: center; gap: 5px; color: var(--cwk-muted); font-size: 12px; font-weight: 400; }
.cwl-btn.cwl-act-link {
  height: auto; padding: 0; border: 0; background: transparent; color: var(--cwk-accent);
  font: inherit; font-size: inherit; cursor: pointer;
}
.cwl-btn.cwl-act-link:hover:not(:disabled) { background: transparent; text-decoration: underline; }
.cwl-btn.cwl-act-studio { font-size: 12.5px; }
.cwl-act-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 14px 4px; }
.cwl-act-groups { flex: 1; min-height: 0; overflow: auto; padding: 4px 14px 16px; }
.cwl-act-day {
  display: flex; justify-content: space-between; margin: 12px 0 6px;
  color: var(--cwk-muted); font-size: 12.5px; font-weight: 400;
}
.cwl-act-day-count { color: var(--cwk-soft); }
.cwl-act-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.cwl-act-row { display: grid; grid-template-columns: 10px 40px minmax(0, 1fr); column-gap: 10px; align-items: start; }
.cwl-act-dot { width: 8px; height: 8px; margin-top: 5px; border-radius: var(--cwk-radius-xs); background: var(--cwk-soft); }
.cwl-act-dot[data-category="plan"] { background: var(--cwk-warn); }
.cwl-act-dot[data-category="merge"] { background: var(--cwk-success); }
.cwl-act-dot[data-category="asset"] { background: var(--cwk-accent); }
.cwl-act-dot[data-category="rule"] { background: var(--cwk-ink); }
.cwl-act-time { color: var(--cwk-muted); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.cwl-act-body { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cwl-act-label { color: var(--cwk-muted); font-size: 12px; line-height: 18px; }
.cwl-act-text { color: var(--cwk-ink); font-size: 13px; overflow-wrap: anywhere; }
.cwl-act-detail { color: var(--cwk-muted); font-size: 12px; }
.cwl-act-error { color: var(--cwk-danger); font-size: 12px; }
.cwl-act-more { width: 100%; margin: 14px 0 0; }
`
