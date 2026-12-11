/**
 * 甘特视图（T-0052）样式：顶部预计完成 / 刻度 / 适应，底部图例，受阻条与状态文字。
 * 颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 *
 * 旧的任务列 / 时间轴样式还在 kit-styles.ts（T-0028），这里只补 T-0052 的新元素，并用
 * .cwl-gantt[data-fit="true"] 覆盖窄屏的 520px 最小宽度。样式由组件挂一次 <style>
 * （styles.ts 不在 T-0052 的 writeSet，沿用 T-0049 的做法）。
 */
export const PLAN_GANTT_CSS = `
.cwl-gantt-head {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 6px 12px; padding: 0 0 8px;
}
.cwl-gantt-eta { color: var(--cwk-muted); font-size: 12px; white-space: nowrap; }
.cwl-gantt-eta-value { color: var(--cwk-ink); font-weight: 500; font-variant-numeric: tabular-nums; }

.cwl-gantt-controls { display: flex; align-items: center; gap: 6px; }
.cwl-gantt-scale {
  display: inline-flex; border: 1px solid var(--cwk-borderSoft);
  border-radius: var(--cwk-radius-sm); overflow: hidden;
}
.cwl-btn.cwl-gantt-scale-btn {
  height: 24px; padding: 0 8px; border: 0; border-radius: 0;
  background: transparent; color: var(--cwk-muted);
  font-size: 11.5px; font-weight: 400;
}
.cwl-btn.cwl-gantt-scale-btn:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-btn.cwl-gantt-scale-btn[aria-pressed="true"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); font-weight: 500; }
.cwl-gantt-scale .cwl-btn + .cwl-btn { border-left: 1px solid var(--cwk-borderSoft); }
.cwl-btn.cwl-gantt-fit {
  height: 24px; padding: 0 8px;
  border: 1px solid var(--cwk-borderSoft); border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-muted);
  font-size: 11.5px; font-weight: 400;
}
.cwl-btn.cwl-gantt-fit:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-btn.cwl-gantt-fit[aria-pressed="true"] {
  border-color: var(--cwk-accent); background: var(--cwk-accentSoft); color: var(--cwk-accent);
}

.cwl-gantt[data-fit="true"] .cwl-gantt-scroll { overflow-x: hidden; }
.cwl-gantt[data-fit="true"] .cwl-gantt-inner { min-width: 0; }

.cwl-gantt-legend {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px;
  padding: 8px 2px 0;
  color: var(--cwk-muted); font-size: 11px;
}
.cwl-gantt-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.cwl-gantt-legend-swatch {
  width: 16px; height: 8px; flex: 0 0 auto;
  border-radius: var(--cwk-radius-xs);
}
.cwl-gantt-legend-swatch[data-kind="active"] { background: var(--cwk-accent); }
.cwl-gantt-legend-swatch[data-kind="done"] { background: var(--cwk-success); }
.cwl-gantt-legend-swatch[data-kind="estimated"] { background: var(--cwk-surface); box-shadow: inset 0 0 0 1px var(--cwk-soft); }
.cwl-gantt-legend-swatch[data-kind="cancelled"] { background: var(--cwk-surfaceMuted); box-shadow: inset 0 0 0 1px var(--cwk-border); }

.cwl-gantt-bar[data-blocked="true"] { box-shadow: inset 0 0 0 1.5px var(--cwk-danger); }
.cwl-gantt-bar[data-critical="true"] { outline: 1px solid var(--cwk-warn); outline-offset: 1px; }
.cwl-gantt .cwl-gantt-note { padding-left: 6px; }
.cwl-gantt-note[data-placement="before"] { padding-left: 0; padding-right: 6px; }
.cwl-gantt-note[data-placement="below"] { top: 23px; padding-left: 4px; }
/* 状态文字放到条下方时这一行加高，避免压到下一行的条。 */
.cwl-gantt-label[data-note-below="true"],
.cwl-gantt-track[data-note-below="true"] { height: 40px; }
.cwl-gantt .cwl-gantt-note-danger { color: var(--cwk-danger); text-decoration: none; }
.cwl-gantt .cwl-gantt-note-warn { color: var(--cwk-warn); text-decoration: none; }
.cwl-gantt .cwl-gantt-note-btn {
  border: 0; padding: 0 0 0 6px; background: transparent;
  font: inherit; font-size: 11px; line-height: 1.2; cursor: pointer;
}
.cwl-gantt .cwl-gantt-note-btn[data-placement="before"] { padding: 0 6px 0 0; }
.cwl-gantt .cwl-gantt-note-btn:hover { text-decoration: underline; }
`

/** 挂一次样式；用 data 标记避免热重载 / 重复 import 时重复挂。 */
export function ensurePlanGanttStyles(): void {
  if (typeof document === 'undefined') return
  if (document.querySelector('style[data-cwl-css="plan-gantt"]') !== null) return
  const tag = document.createElement('style')
  tag.dataset.cwlCss = 'plan-gantt'
  tag.textContent = PLAN_GANTT_CSS
  document.head.appendChild(tag)
}
