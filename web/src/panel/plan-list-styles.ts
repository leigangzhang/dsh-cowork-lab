/**
 * 列表视图（T-0051）样式。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 *
 * 宽面板：筛选 chip 一行，表格七列（任务 / 状态 / 依赖 / 用时 / 预计 / 更新 / 入口）。
 * 窄面板（容器 ≤ 360px，沿用计划卡片的容器查询）：只留任务、状态、用时、预计。
 * 样式由组件模块挂一次 <style>（styles.ts 不在 T-0051 的 writeSet）；选择器带 .cwl-plan-list 前缀，
 * 覆盖 kit-styles.ts 里旧的八列网格。
 */
export const PLAN_LIST_CSS = `
.cwl-pl-filters {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px;
  padding: 0 2px 2px; min-width: 0;
}
.cwl-btn.cwl-pl-filter {
  flex: 0 0 auto; height: 24px; padding: 0 7px; white-space: nowrap;
  border: 1px solid var(--cwk-borderSoft); border-radius: var(--cwk-radius-xl);
  background: var(--cwk-surface); color: var(--cwk-muted);
  font-size: 11.5px; font-weight: 400;
}
.cwl-btn.cwl-pl-filter:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-btn.cwl-pl-filter[aria-pressed="true"] {
  border-color: var(--cwk-accent); background: var(--cwk-accentSoft); color: var(--cwk-accent); font-weight: 500;
}
.cwl-btn.cwl-pl-filter[aria-pressed="true"]:hover:not(:disabled) {
  background: var(--cwk-accentSoft); color: var(--cwk-accent);
}
.cwl-pl-filter-count { margin-left: 4px; color: var(--cwk-soft); font-variant-numeric: tabular-nums; }
.cwl-btn.cwl-pl-filter[aria-pressed="true"] .cwl-pl-filter-count { color: var(--cwk-accent); }

/* 七列：任务、状态、依赖、用时、预计、更新、入口。 */
.cwl-plan-list .cwl-plan-row {
  grid-template-columns: minmax(0, 1fr) 50px 40px 38px 36px 42px minmax(36px, auto);
  gap: 6px; padding: 5px 8px;
}
.cwl-plan-list .cwl-plan-row { cursor: pointer; }
.cwl-plan-list .cwl-plan-status .cwl-chip { padding: 0 4px; font-size: 10px; }
.cwl-plan-list .cwl-plan-list-head { padding: 0 8px 2px; color: var(--cwk-soft); }
.cwl-btn.cwl-pl-sort {
  display: inline-flex; align-items: center; gap: 1px; height: auto; padding: 0;
  border: 0; background: transparent; color: var(--cwk-soft);
  font: inherit; font-size: 11px; font-weight: 400; cursor: pointer;
}
.cwl-btn.cwl-pl-sort:hover:not(:disabled) { background: transparent; color: var(--cwk-ink); }
.cwl-btn.cwl-pl-sort[data-sort] { color: var(--cwk-ink); }
.cwl-pl-sort-mark { font-size: 9px; }

.cwl-plan-list .cwl-plan-group-h { margin: 0 0 2px; padding: 0; }
.cwl-btn.cwl-pl-group-toggle {
  display: flex; align-items: baseline; gap: 6px; width: 100%; height: auto;
  padding: 4px 8px; border: 0; border-radius: var(--cwk-radius-sm);
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; text-align: left; cursor: pointer;
}
.cwl-btn.cwl-pl-group-toggle:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-pl-group-title { font-weight: 500; }
.cwl-pl-group-count { color: var(--cwk-soft); font-size: 11.5px; font-variant-numeric: tabular-nums; }

.cwl-pl-task { min-width: 0; }
.cwl-btn.cwl-pl-task-btn {
  display: flex; align-items: center; gap: 5px; width: 100%; height: auto;
  padding: 0; border: 0; background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 11.5px; text-align: left; cursor: pointer;
}
.cwl-btn.cwl-pl-task-btn:hover:not(:disabled) { background: transparent; }
.cwl-pl-caret { flex: 0 0 auto; width: 10px; color: var(--cwk-soft); font-size: 10px; line-height: 1.6; }
.cwl-pl-id { flex: 0 0 auto; color: var(--cwk-soft); font-size: 11px; font-variant-numeric: tabular-nums; }
.cwl-pl-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.cwl-pl-time, .cwl-pl-estimate, .cwl-pl-col-deps, .cwl-pl-col-updated {
  color: var(--cwk-muted); font-variant-numeric: tabular-nums;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-pl-time[data-over="true"] { color: var(--cwk-warn); }
.cwl-pl-col-deps { color: var(--cwk-soft); }
.cwl-pl-col-entry { display: flex; align-items: center; justify-content: flex-end; gap: 4px; min-width: 0; white-space: nowrap; }
.cwl-pl-entry-text { color: var(--cwk-accent); font-size: 11px; }
.cwl-btn.cwl-plan-open.cwl-plan-open-inbox { color: var(--cwk-warn); }
.cwl-plan-list .cwl-plan-row[data-critical="true"] { box-shadow: inset 2px 0 0 var(--cwk-warn); }
.cwl-btn.cwl-pl-filter-cp[aria-pressed="true"] { background: var(--cwk-warnSoft); color: var(--cwk-warn); }
.cwl-plan-list .cwl-plan-row[data-expanded="true"] { background: var(--cwk-accentSoft); }

.cwl-pl-detail {
  margin: 2px 0 6px; padding: 10px 12px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
}
.cwl-pl-facts {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 6px 12px; margin: 0;
}
.cwl-pl-fact dt { color: var(--cwk-soft); font-size: 10.5px; }
.cwl-pl-fact dd {
  margin: 2px 0 0; color: var(--cwk-ink); font-size: 11.5px;
  font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}

@container (max-width: 360px) {
  .cwl-plan-list .cwl-plan-row { grid-template-columns: minmax(0, 1fr) 50px 38px 36px; gap: 4px; padding: 4px 8px; }
  .cwl-plan-list .cwl-pl-col-deps,
  .cwl-plan-list .cwl-pl-col-updated,
  .cwl-plan-list .cwl-plan-list-head .cwl-pl-col-entry { display: none; }
  /* 窄屏不占列，但其它 spec 仍要 hover 行后点「会话」打开工作项：做成行尾浮层。 */
  .cwl-plan-list .cwl-plan-row .cwl-pl-col-entry {
    position: absolute; right: 8px; top: 50%; transform: translateY(-50%);
    display: flex; opacity: 0; pointer-events: none;
  }
  .cwl-plan-list .cwl-plan-row:hover .cwl-pl-col-entry,
  .cwl-plan-list .cwl-plan-row:focus-within .cwl-pl-col-entry { opacity: 1; pointer-events: auto; }
  .cwl-btn.cwl-pl-group-toggle { padding: 3px 8px; }
  .cwl-pl-detail { margin: 2px 0 4px; padding: 8px 10px; }
  .cwl-pl-facts { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 8px; }
}
`

/** 挂一次样式（T-0049 同款做法）；用 data 标记避免热重载 / 重复 import 时重复挂。 */
export function ensurePlanListStyles(): void {
  if (typeof document === 'undefined') return
  if (document.querySelector('style[data-cwl-css="plan-list"]') !== null) return
  const tag = document.createElement('style')
  tag.dataset.cwlCss = 'plan-list'
  tag.textContent = PLAN_LIST_CSS
  document.head.appendChild(tag)
}
