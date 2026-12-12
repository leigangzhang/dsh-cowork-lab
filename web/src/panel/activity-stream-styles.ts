/**
 * 活动流（T-0046）样式，对齐设计稿 Studio.dc.html 右半边（420×776）。
 * 颜色只用 var(--cwk-*) / var(--cwl-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 * 类别 Chip 复用 .cwl-studio-chip，底部说明与「更早」框复用工作项列表的 .cwl-wil-foot / .cwl-wil-done。
 *
 * 面板标签条是共享部件（.cwl-panel-tabs / .cwl-panel-tab）。设计稿的标签条比共享实现
 * 矮 4px（padding 10/8）、窄 12px（左内边距 8 + gap 2）；这一页先按设计稿收口，
 * 选择器限定在活动流，其他页面的标签条与截图基线不受影响。
 */
export const ACTIVITY_STREAM_CSS = `
.cwl-panel-body:has(> .cwl-act) { padding: 0; display: flex; }
.cwl-act { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 13px; line-height: 1.5; }
.cwl-panel:has(#cwl-panel-activity) .cwl-panel-tabs { gap: 2px; padding: 6px 8px 0; }
.cwl-panel:has(#cwl-panel-activity) .cwl-panel-tab { padding: 10px 12px 8px; }
.cwl-act-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 14px 0; }
.cwl-act-title { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--cwk-ink); font-size: 14px; font-weight: 500; line-height: 1.5; }
.cwl-act-live { display: inline-flex; align-items: center; gap: 6px; color: var(--cwk-soft); font-size: 12px; font-weight: 400; line-height: 1.5; }
.cwl-act .cwl-wil-live { background: var(--cwl-dot-ok); }
.cwl-btn.cwl-act-link {
  height: auto; padding: 0; border: 0; background: transparent; color: var(--cwk-accent);
  font: inherit; font-size: inherit; line-height: inherit; cursor: pointer;
}
.cwl-btn.cwl-act-link:hover:not(:disabled) { background: transparent; text-decoration: underline; }
.cwl-btn.cwl-act-studio { font-size: 12px; line-height: 1.5; }
.cwl-act-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 14px 0; }
.cwl-act .cwl-studio-chip {
  gap: 0; height: 28px; padding: 0 10px;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-muted);
  box-shadow: none; font-size: 12px; font-weight: 400; line-height: 1.5;
}
.cwl-act .cwl-studio-chip:hover:not([aria-pressed="true"]) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-act .cwl-studio-chip[aria-pressed="true"] {
  border-color: var(--cwl-selected); background: var(--cwl-selected); color: var(--cwl-selected-ink);
  font-weight: 400;
}
.cwl-act-groups { flex: 1; min-height: 0; overflow: auto; padding: 8px 14px; }
.cwl-act-day {
  display: flex; justify-content: space-between; margin: 0; padding: 6px 0;
  color: var(--cwk-soft); font-size: 12px; font-weight: 400; line-height: 1.5;
}
.cwl-act-day-count { color: var(--cwk-soft); }
.cwl-act-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0; }
.cwl-act-row { display: grid; grid-template-columns: 12px 40px minmax(0, 1fr); column-gap: 8px; align-items: start; padding: 8px 0; }
.cwl-act-dot { width: 10px; height: 10px; margin-top: 5px; border-radius: 50%; background: var(--cwl-dot-idle); }
.cwl-act-dot[data-category="plan"] { background: var(--cwl-dot-warn); }
.cwl-act-dot[data-category="merge"] { background: var(--cwl-dot-ok); }
.cwl-act-dot[data-category="asset"] { background: var(--cwk-accent); }
.cwl-act-dot[data-category="rule"] { background: var(--cwk-muted); }
.cwl-act-time { color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-act-body { min-width: 0; display: flex; flex-direction: column; gap: 0; }
.cwl-act-label { color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-act-text { color: var(--cwk-ink); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
.cwl-act-detail { color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-act-error { color: var(--cwk-danger); font-size: 12px; line-height: 1.5; }
.cwl-act .cwl-act-more {
  width: 100%; margin: 6px 0 0; padding: 8px 12px; gap: 0;
  border: 1px dashed var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-muted);
  font-size: 12px; line-height: 1.5;
}
.cwl-act .cwl-wil-foot {
  border-top: 1px solid var(--cwk-borderSoft);
  color: var(--cwk-soft); font-size: 12px; line-height: 1.5;
}
`
