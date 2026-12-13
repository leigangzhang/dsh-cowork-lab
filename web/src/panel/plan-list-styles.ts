/**
 * 列表视图（T-0051；P7 对齐设计稿 PlanList.dc.html）样式。
 * 颜色只用 var(--cwk-*) / var(--cwl-*)；字重 ≤ 500；圆角只用 --cwk-radius-*（进度条/关键路径条用 2px）。
 *
 * 宽面板：筛选条 + 搜索/分组 + 七列表格（任务 26% / 状态 13% / 依赖 11% / 用时预计 17% / 上下文 14% / 更新 11% / 操作 8%）。
 * 窄面板（容器 ≤ 360px，沿用计划卡片的容器查询）：只留任务、状态、用时 / 预计，操作入口悬停浮层显示。
 */
export const PLAN_LIST_CSS = `
.cwl-plan-list {
  display: flex; flex-direction: column; gap: 14px; min-width: 0;
  color: var(--cwk-ink); font-size: 13px; line-height: 1.5;
}

.cwl-pl-filters {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  min-width: 0;
}
.cwl-btn.cwl-pl-filter {
  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 0;
  height: 28px; padding: 0 12px; white-space: nowrap;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface); color: var(--cwk-muted);
  font-size: 12px; font-weight: 400; line-height: 1.5;
}
.cwl-btn.cwl-pl-filter:hover:not(:disabled) {
  background: var(--cwk-surfaceMuted); color: var(--cwk-ink);
}
.cwl-btn.cwl-pl-filter[aria-pressed="true"] {
  border-color: var(--cwl-selected); background: var(--cwl-selected);
  color: var(--cwl-selected-ink); font-weight: 400;
}
.cwl-btn.cwl-pl-filter[aria-pressed="true"]:hover:not(:disabled) {
  background: var(--cwl-selected); color: var(--cwl-selected-ink);
}
.cwl-pl-filter-count {
  color: inherit;
}

.cwl-pl-tools {
  margin-left: auto; display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  min-width: 0;
}
.cwl-pl-search {
  display: inline-flex; align-items: center; gap: 6px;
  width: 224px; height: 32px; padding: 0 12px; box-sizing: border-box;
  border-radius: var(--cwk-radius-md); background: var(--cwk-surfaceMuted);
  color: var(--cwk-soft);
}
.cwl-pl-search svg { flex: 0 0 auto; }
.cwl-pl-search-input {
  border: 0; background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 12px; width: 150px; min-width: 0; outline-offset: 2px;
  /* input[type=search] 的浏览器自带外观（放大镜、清除按钮、圆角）全部去掉，只留我们自己的图标。 */
  appearance: none; -webkit-appearance: none;
}
.cwl-pl-search-input::-webkit-search-decoration,
.cwl-pl-search-input::-webkit-search-cancel-button,
.cwl-pl-search-input::-webkit-search-results-button,
.cwl-pl-search-input::-webkit-search-results-decoration {
  appearance: none; -webkit-appearance: none; display: none;
}
.cwl-pl-search-input::placeholder { color: var(--cwk-soft); }

.cwl-pl-cp {
  display: inline-block; width: 3px; height: 14px; flex: 0 0 auto;
  border-radius: 2px; background: var(--cwk-accent);
  margin-right: 6px; vertical-align: -2px;
}
.cwl-btn.cwl-pl-filter-cp .cwl-pl-cp { margin-right: 6px; vertical-align: middle; }

.cwl-pl-table {
  width: 100%; border-collapse: collapse; table-layout: fixed;
  font-size: 13px; color: var(--cwk-ink);
}
.cwl-pl-table th, .cwl-pl-table td { box-sizing: border-box; }
.cwl-pl-table th {
  font-weight: 500; font-size: 12px; color: var(--cwk-soft);
  text-align: left; padding: 8px 10px;
  border-bottom: 1px solid var(--cwk-borderSoft);
  white-space: nowrap;
}
.cwl-pl-table .cwl-pl-col-task { width: 26%; }
.cwl-pl-table .cwl-pl-col-status { width: 13%; }
.cwl-pl-table .cwl-pl-col-deps { width: 11%; }
.cwl-pl-table .cwl-pl-col-time { width: 17%; white-space: nowrap; }
.cwl-pl-table .cwl-pl-col-context { width: 14%; white-space: nowrap; }
.cwl-pl-table .cwl-pl-col-updated { width: 11%; }
.cwl-pl-table .cwl-pl-col-entry { width: 8%; white-space: nowrap; }

.cwl-btn.cwl-pl-sort {
  display: inline-flex; align-items: center; gap: 2px; height: auto; padding: 0;
  border: 0; border-radius: 0; background: transparent; color: var(--cwk-soft);
  font: inherit; font-size: 12px; font-weight: 500; cursor: pointer;
}
.cwl-btn.cwl-pl-sort:hover:not(:disabled) { background: transparent; color: var(--cwk-ink); }
.cwl-btn.cwl-pl-sort[data-sort] { color: var(--cwk-ink); }
.cwl-pl-sort-mark { font-size: 12px; }

.cwl-pl-group-row td {
  background: var(--cwl-panel-tint); font-size: 12px; color: var(--cwk-muted);
  padding: 7px 10px; border-bottom: 1px solid var(--cwl-hairline);
}
.cwl-btn.cwl-pl-group-toggle {
  display: block; width: 100%; height: auto;
  padding: 0; border: 0; border-radius: 0;
  background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5; text-align: left; cursor: pointer;
}
.cwl-btn.cwl-pl-group-toggle:hover:not(:disabled) { background: transparent; color: var(--cwk-ink); }
.cwl-pl-group-label { font-weight: 400; }

.cwl-plan-list .cwl-pl-table tr.cwl-plan-row {
  display: table-row; padding: 0; border-radius: 0;
  font-size: 13px; color: var(--cwk-ink); cursor: pointer;
}
.cwl-plan-list .cwl-pl-table tr.cwl-plan-row td {
  padding: 9px 10px; border-bottom: 1px solid var(--cwl-hairline);
  vertical-align: middle;
}
.cwl-plan-list .cwl-pl-table tr.cwl-plan-row:hover td {
  background: var(--cwl-panel-tint);
}
.cwl-plan-list .cwl-pl-table tr.cwl-plan-row[data-running="true"] td {
  background: color-mix(in srgb, var(--cwk-accentSoft) 44%, var(--cwk-surface));
}
.cwl-plan-list .cwl-pl-table tr.cwl-plan-row[data-expanded="true"] td {
  background: var(--cwk-accentSoft);
}

.cwl-btn.cwl-pl-task-btn {
  display: flex; align-items: center; gap: 0; width: 100%; height: auto;
  padding: 0; border: 0; border-radius: 0; background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 13px; font-weight: 400; text-align: left; cursor: pointer;
}
.cwl-btn.cwl-pl-task-btn:hover:not(:disabled) { background: transparent; }
.cwl-plan-row[data-running="true"] .cwl-btn.cwl-pl-task-btn { font-weight: 500; }
.cwl-plan-row[data-waiting="true"] .cwl-btn.cwl-pl-task-btn { color: var(--cwk-muted); }
.cwl-pl-id { flex: 0 0 auto; margin-right: 3.5px; }
.cwl-pl-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.cwl-pl-status {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; white-space: nowrap;
}
.cwl-pl-status-ic { flex: 0 0 auto; }
.cwl-pl-status[data-tone="ok"] { color: var(--cwk-success); }
.cwl-pl-status[data-tone="accent"] { color: var(--cwl-selected-ink); }
.cwl-pl-status[data-tone="model"] { color: var(--cwk-model); }
.cwl-pl-status[data-tone="danger"] { color: var(--cwk-danger); }
.cwl-pl-status[data-tone="warn"] { color: var(--cwk-warn); }
.cwl-pl-status[data-tone="neutral"] { color: var(--cwk-soft); }

.cwl-pl-sub {
  color: var(--cwk-soft); font-size: 12px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-pl-time-cell { display: contents; }
/* 表格窄到时间列放不下时：先压进度条，再截数字，不盖到旁边的上下文列。 */
@container (max-width: 1040px) {
  .cwl-pl-time-cell { display: flex; align-items: baseline; min-width: 0; white-space: nowrap; }
  .cwl-pl-time-text { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .cwl-pl-time-cell .cwl-pl-meter { flex: 0 999 56px; min-width: 0; }
}
.cwl-pl-meter { flex: 0 999 56px; min-width: 0; }
.cwl-pl-meter {
  display: inline-block; flex: 0 0 auto; width: 56px; height: 4px;
  border-radius: 2px; background: var(--cwk-borderSoft);
  vertical-align: middle; margin-right: 6px; overflow: hidden;
}
.cwl-pl-meter-fill { display: block; height: 4px; border-radius: 2px; background: var(--cwl-dot-idle); }
.cwl-pl-meter-fill[data-tone="accent"] { background: var(--cwk-accent); }
.cwl-pl-meter-fill[data-tone="warn"] { background: var(--cwl-dot-warn); }
.cwl-pl-time-text[data-over="true"],
.cwl-pl-time[data-over="true"] { color: var(--cwk-warn); }

.cwl-plan-list .cwl-btn.cwl-plan-open {
  display: inline; height: auto; padding: 0; border: 0; border-radius: 0;
  background: transparent; color: var(--cwk-accent);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5;
}
.cwl-plan-list .cwl-btn.cwl-plan-open + .cwl-btn.cwl-plan-open { margin-left: 6px; }
.cwl-plan-list .cwl-btn.cwl-plan-open:hover:not(:disabled) {
  background: transparent; color: var(--cwl-selected-ink); text-decoration: underline;
}
.cwl-plan-list .cwl-btn.cwl-plan-open.cwl-plan-open-inbox { color: var(--cwk-accent); }
.cwl-pl-entry-text { color: var(--cwk-accent); font-size: 12px; }
.cwl-btn.cwl-plan-open.cwl-pl-hover-only { display: none; }
.cwl-plan-row:hover .cwl-btn.cwl-plan-open.cwl-pl-hover-only,
.cwl-plan-row:focus-within .cwl-btn.cwl-plan-open.cwl-pl-hover-only { display: inline; }

.cwl-pl-detail-row td {
  padding: 4px 10px 10px; border-bottom: 1px solid var(--cwl-hairline);
}
.cwl-pl-detail {
  padding: 10px 12px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
}
.cwl-pl-facts {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 6px 12px; margin: 0;
}
.cwl-pl-fact dt { color: var(--cwk-soft); font-size: 12px; }
.cwl-pl-fact dd {
  margin: 2px 0 0; color: var(--cwk-ink); font-size: 12px;
  font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}

.cwl-pl-legend {
  display: flex; flex-wrap: wrap; align-items: center; gap: 16px;
  font-size: 12px; color: var(--cwk-soft);
}
.cwl-pl-legend-item { display: inline-flex; align-items: center; }

@container (max-width: 640px) {
  .cwl-pl-tools { margin-left: 0; width: 100%; }
  .cwl-pl-search { flex: 1 1 140px; width: auto; min-width: 0; }
  .cwl-pl-search-input { width: 100%; }
  .cwl-plan-list .cwl-pl-table,
  .cwl-plan-list .cwl-pl-table thead,
  .cwl-plan-list .cwl-pl-table tbody,
  .cwl-plan-list .cwl-pl-table tr { display: block; width: 100%; }
  .cwl-plan-list .cwl-pl-table thead tr,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row {
    display: grid; grid-template-columns: minmax(0, 1fr) 98px 82px;
    gap: 6px; align-items: center; padding: 7px 8px; position: relative;
    box-sizing: border-box;
  }
  .cwl-plan-list .cwl-pl-table thead tr { border-bottom: 1px solid var(--cwk-borderSoft); }
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row { border-bottom: 1px solid var(--cwl-hairline); }
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row:hover td,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row[data-running="true"] td,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row[data-expanded="true"] td { background: transparent; }
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row:hover { background: var(--cwl-panel-tint); }
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row[data-running="true"] {
    background: color-mix(in srgb, var(--cwk-accentSoft) 44%, var(--cwk-surface));
  }
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row[data-expanded="true"] { background: var(--cwk-accentSoft); }
  .cwl-plan-list .cwl-pl-table th,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row td {
    display: block; width: auto; padding: 0; border-bottom: 0; min-width: 0;
  }
  .cwl-plan-list .cwl-pl-table .cwl-pl-group-row td { display: block; width: 100%; box-sizing: border-box; }
  .cwl-plan-list .cwl-pl-table th.cwl-pl-col-deps,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row td.cwl-pl-col-deps,
  .cwl-plan-list .cwl-pl-table th.cwl-pl-col-context,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row td.cwl-pl-col-context,
  .cwl-plan-list .cwl-pl-table th.cwl-pl-col-updated,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row td.cwl-pl-col-updated,
  .cwl-plan-list .cwl-pl-table thead th.cwl-pl-col-entry { display: none; }
  .cwl-pl-meter { display: none; }
  .cwl-pl-time-text { overflow: hidden; text-overflow: ellipsis; }
  /* 窄屏不占列，但其它 spec 仍要 hover 行后点「会话」打开工作项：做成行尾浮层。 */
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row td.cwl-pl-col-entry {
    position: absolute; right: 8px; top: 50%; transform: translateY(-50%);
    display: flex; opacity: 0; pointer-events: none;
    background: var(--cwk-surface); padding: 2px 6px; border-radius: var(--cwk-radius-xs);
  }
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row:hover td.cwl-pl-col-entry,
  .cwl-plan-list .cwl-pl-table tr.cwl-plan-row:focus-within td.cwl-pl-col-entry { opacity: 1; pointer-events: auto; }
  .cwl-plan-list .cwl-pl-detail-row td { display: block; padding: 4px 0; }
  .cwl-pl-detail { padding: 8px 10px; }
  .cwl-pl-facts { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 8px; }
}
.cwl-btn.cwl-plan-open-inbox { position: relative; overflow: visible; padding-right: 10px; }
.cwl-pl-inbox-badge {
  position: absolute; top: -6px; right: -6px; min-width: 14px; height: 14px; padding: 0 3px; box-sizing: border-box;
  display: inline-flex; align-items: center; justify-content: center; border-radius: var(--cwk-radius-md);
  background: var(--cwk-danger); color: var(--cwk-surface); font-size: 10px; font-weight: 500; line-height: 1;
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
