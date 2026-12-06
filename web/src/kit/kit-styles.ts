/**
 * lab 控件外观：共享控件（web/src/shared/ui）只管行为和无障碍，外观由调用方的类决定。
 * 这里给每种控件一套 `cwl-*` 类，面板原型统一用它们，不各写一套。
 *
 * 规则：颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 var(--cwk-radius-*)；少边框，靠底色区分层级。
 * 定稿后随界面迁回 dsh-cowork，由那边决定是否并入 src/client/ui/styles.ts。
 */
export const KIT_CSS = `
.cwl-btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 12px;
  border: 0; border-radius: var(--cwk-radius-sm);
  font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer;
  background: var(--cwk-surfaceMuted); color: var(--cwk-ink);
}
.cwl-btn[data-variant="primary"] { background: var(--cwk-accent); color: var(--cwk-surface); }
.cwl-btn[data-variant="ghost"] { background: transparent; color: var(--cwk-accent); }
.cwl-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--cwk-accent) 10%, var(--cwk-surfaceMuted)); }
.cwl-btn[data-variant="primary"]:hover:not(:disabled) { background: color-mix(in srgb, var(--cwk-accent) 88%, var(--cwk-ink)); }
.cwl-btn[data-variant="ghost"]:hover:not(:disabled) { background: var(--cwk-accentSoft); }
.cwl-btn:disabled { opacity: 0.45; cursor: default; }
.cwl-btn:focus-visible, .cwl-icon-btn:focus-visible, .cwl-input:focus-visible, .cwl-card[role="button"]:focus-visible, button.cwl-card:focus-visible {
  outline: 2px solid var(--cwk-accent); outline-offset: 2px;
}

.cwl-icon-btn {
  width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: var(--cwk-radius-sm); background: transparent; color: var(--cwk-muted);
  font: inherit; cursor: pointer;
}
.cwl-icon-btn:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }

.cwl-chip {
  display: inline-flex; align-items: center; height: 20px; padding: 0 8px;
  border-radius: var(--cwk-radius-xs); font-size: 11.5px; font-weight: 500;
  background: var(--cwk-surfaceMuted); color: var(--cwk-muted);
}
.cwl-chip[data-tone="accent"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); }
.cwl-chip[data-tone="ok"] { background: var(--cwk-successSoft); color: var(--cwk-success); }
.cwl-chip[data-tone="warn"] { background: var(--cwk-warnSoft); color: var(--cwk-warn); }
.cwl-chip[data-tone="danger"] { background: var(--cwk-dangerSoft); color: var(--cwk-danger); }
.cwl-chip[data-tone="model"] { background: var(--cwk-modelSoft); color: var(--cwk-model); }

.cwl-card {
  display: block; width: 100%; box-sizing: border-box; text-align: left;
  padding: 12px 14px; border: 0; border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-ink); font: inherit;
  box-shadow: 0 0 0 0.5px var(--cwk-borderSoft);
}
button.cwl-card { cursor: pointer; }
button.cwl-card:hover { background: var(--cwk-surfaceMuted); }
.cwl-card-title { font-weight: 500; margin-bottom: 4px; }
.cwl-card-meta { color: var(--cwk-muted); font-size: 12px; }

.cwl-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--cwk-muted); }
.cwl-input {
  height: 30px; padding: 0 10px; box-sizing: border-box;
  border: 0; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted); color: var(--cwk-ink); font: inherit; font-size: 13px;
}
.cwl-input::placeholder { color: var(--cwk-soft); }
.cwl-input:disabled { opacity: 0.5; }

.cwl-skeleton-row { display: flex; flex-direction: column; gap: 6px; padding: 10px 0; }
.cwl-skeleton-title, .cwl-skeleton-line { height: 10px; border-radius: var(--cwk-radius-xs); background: var(--cwk-surfaceMuted); }
.cwl-skeleton-title { width: 40%; }
.cwl-skeleton-line { width: 80%; }

.cwl-menu-anchor { position: relative; display: inline-block; }
.cwl-empty .cwl-btn { margin-top: 12px; background: var(--cwk-surface); }
/* 共享表没给不可用菜单项样式；先在 lab 补上，迁回时并入 CWK_CSS。 */
.cwk-menu-item:disabled { opacity: 0.45; cursor: default; }
.cwk-menu-item:disabled:hover { background: transparent; }

/* 收件箱：一行一项，原位展开一项。 */
.cwl-inbox { margin-bottom: 16px; }
.cwl-inbox-h { margin: 0 0 8px; font-size: 12.5px; font-weight: 500; color: var(--cwk-muted); }
.cwl-inbox-count { margin-left: 4px; color: var(--cwk-soft); }
.cwl-inbox-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.cwl-inbox-item { border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted); }
.cwl-inbox-item[data-open="true"] { background: var(--cwk-surface); box-shadow: inset 0 0 0 0.5px var(--cwk-border); }
.cwl-inbox-row {
  width: 100%; display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 6px 10px;
  border: 0; border-radius: var(--cwk-radius-sm); background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 12.5px; text-align: left; cursor: pointer;
}
.cwl-inbox-row:hover { background: color-mix(in srgb, var(--cwk-accent) 6%, transparent); }
.cwl-inbox-row:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-inbox-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-inbox-task { color: var(--cwk-soft); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.cwl-inbox-body { padding: 2px 12px 12px; }
.cwl-inbox-text { white-space: pre-wrap; color: var(--cwk-muted); font-size: 12.5px; line-height: 1.6; }
.cwl-inbox-meta { margin-top: 8px; color: var(--cwk-soft); font-size: 11.5px; }
.cwl-inbox-note { display: block; width: 100%; box-sizing: border-box; margin-top: 10px; }
.cwl-inbox-actions { display: flex; gap: 8px; margin-top: 12px; }
.cwl-inbox-done { margin: 8px 0 0; color: var(--cwk-soft); font-size: 11.5px; }

/* 主题：一行一个主题，任务号、状态与上下文用量；标题和任务标题超长省略，不撑宽面板。 */
.cwl-topics { display: flex; flex-direction: column; gap: 8px; }
.cwl-topics-h { margin: 0; font-size: 12.5px; font-weight: 500; color: var(--cwk-muted); }
.cwl-topics-count { margin-left: 4px; color: var(--cwk-soft); }
.cwl-topic-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.cwl-topic-row {
  display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 36px; padding: 6px 10px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted);
  font-size: 12.5px; color: var(--cwk-ink);
}
.cwl-topic-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-topic-task {
  flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cwk-muted); font-size: 12px;
}
.cwl-topic-row .cwl-chip { flex-shrink: 0; }
.cwl-topic-row .cwl-chip[data-tone="neutral"] { background: var(--cwk-surface); color: var(--cwk-muted); }
.cwl-topic-context { flex-shrink: 0; color: var(--cwk-soft); font-size: 11.5px; font-variant-numeric: tabular-nums; }

/* 运行参数：计划页收件箱下方的只读卡片与编辑表单；窄面板两列自适应，不撑宽。 */
.cwl-params { margin-top: 0; padding: 14px 16px; }
.cwl-params-h { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; }
.cwl-params-title { font-size: 12.5px; font-weight: 500; color: var(--cwk-muted); }
.cwl-params-plan { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--cwk-ink); font-size: 12.5px; }
.cwl-params-editing { color: var(--cwk-accent); font-size: 11.5px; }
.cwl-params-rows { list-style: none; margin: 0; padding: 0; }
.cwl-params-row { display: flex; align-items: center; gap: 8px; min-height: 28px; font-size: 12.5px; }
.cwl-params-label { flex: 0 0 84px; color: var(--cwk-muted); }
.cwl-params-value { flex: 1 1 auto; min-width: 0; color: var(--cwk-ink); font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-params-row .cwl-chip { flex-shrink: 0; }
.cwl-params-form { display: flex; flex-direction: column; gap: 10px; }
.cwl-params-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; }
.cwl-params-field { min-width: 0; }
.cwl-params-field-wide { grid-column: 1 / -1; }
.cwl-params-field .cwl-input { width: 100%; }
.cwl-params-segments { display: flex; flex-wrap: wrap; gap: 4px; }
.cwl-params-segments .cwl-btn { padding: 0 8px; }
.cwl-params-error { margin: 2px 0 0; color: var(--cwk-danger); font-size: 11.5px; line-height: 1.4; }
.cwl-params-actions { display: flex; gap: 8px; }

/* 运行参数弹窗（P7，1.6.0）：设计稿 docs/design/p7/run-params.png。 */
.cwl-rp-scrim {
  position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; padding: 16px;
  background: color-mix(in srgb, var(--cwk-ink) 18%, transparent);
}
.cwl-rp-dialog {
  display: flex; flex-direction: column; width: min(690px, 100%); max-height: 100%;
  background: var(--cwk-surface); color: var(--cwk-ink); border-radius: var(--cwk-radius-sm);
  box-shadow: 0 12px 40px color-mix(in srgb, var(--cwk-ink) 16%, transparent); outline: none;
}
.cwl-rp-head { display: flex; align-items: center; padding: 22px 28px 0; }
.cwl-rp-heading { flex: 1 1 auto; margin: 0; font-size: 19px; font-weight: 500; }
.cwl-rp-close.cwl-icon-btn, .cwl-rp-close { color: var(--cwk-ink); }
.cwl-rp-scope { display: flex; align-items: center; gap: 12px; padding: 12px 28px 4px; flex-wrap: wrap; }
.cwl-rp-scope-hint { color: var(--cwk-muted); font-size: 13px; }
.cwl-rp-seg {
  display: inline-flex; border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md); overflow: hidden;
}
.cwl-rp-seg-btn {
  height: 36px; padding: 0 16px; border: 0; border-left: 1px solid var(--cwk-border); background: var(--cwk-surface);
  color: var(--cwk-ink); font: inherit; font-size: 13.5px; font-weight: 400; cursor: pointer; white-space: nowrap;
}
.cwl-rp-seg-btn:first-child { border-left: 0; }
.cwl-rp-seg-btn[aria-selected="true"], .cwl-rp-seg-btn[aria-checked="true"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); }
.cwl-rp-seg-btn:disabled { color: var(--cwk-soft); cursor: default; }
.cwl-rp-seg-btn:focus-visible, .cwl-rp-switch:focus-visible, .cwl-rp-select:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }
.cwl-rp-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 0 28px 24px; }
.cwl-rp-section { padding: 20px 0 12px; border-bottom: 1px solid var(--cwk-border); }
.cwl-rp-section-h { margin: 0 0 6px; font-size: 15px; font-weight: 500; }
.cwl-rp-row { display: flex; align-items: center; gap: 16px; min-height: 61px; }
.cwl-rp-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cwl-rp-title { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; }
.cwl-rp-hint { color: var(--cwk-muted); font-size: 12.5px; line-height: 1.45; }
.cwl-rp-control { flex: 0 0 auto; display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
.cwl-rp-dot { width: 6px; height: 6px; border-radius: var(--cwk-radius-xs); background: var(--cwk-accent); }
.cwl-rp-rule {
  padding: 1px 8px; border-radius: var(--cwk-radius-sm); background: var(--cwk-modelSoft); color: var(--cwk-model); font-size: 12px;
}
.cwl-rp-select {
  width: 190px; height: 38px; padding: 0 12px; border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-ink); font: inherit; font-size: 14px;
}
.cwl-rp-select-narrow { width: auto; min-width: 86px; }
.cwl-rp-select:disabled { color: var(--cwk-soft); background: var(--cwk-surfaceMuted); }
.cwl-rp-number, .cwl-rp-time {
  height: 38px; padding: 0 12px; border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-ink); font: inherit; font-size: 14px; font-variant-numeric: tabular-nums;
}
.cwl-rp-number { width: 86px; text-align: right; }
.cwl-rp-time { width: 136px; text-align: center; }
.cwl-rp-time:disabled { color: var(--cwk-soft); }
.cwl-rp-number:focus-visible, .cwl-rp-time:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 0; }
.cwl-rp-unit { width: 32px; color: var(--cwk-muted); font-size: 13px; }
.cwl-rp-stepper { display: flex; align-items: center; gap: 20px; }
.cwl-rp-step.cwl-icon-btn, .cwl-rp-step {
  width: 34px; height: 34px; border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md); color: var(--cwk-accent); font-size: 16px;
}
.cwl-rp-step-value { min-width: 14px; text-align: center; font-size: 15px; font-variant-numeric: tabular-nums; }
.cwl-rp-switch {
  position: relative; width: 42px; height: 24px; flex: 0 0 auto; padding: 0; border: 0; border-radius: var(--cwk-radius-md);
  background: var(--cwk-border); cursor: pointer;
}
.cwl-rp-switch[aria-checked="true"] { background: var(--cwk-accent); }
.cwl-rp-knob {
  position: absolute; top: 4px; left: 4px; width: 16px; height: 16px; border-radius: var(--cwk-radius-sm); background: var(--cwk-surface);
  transition: transform 120ms ease;
}
.cwl-rp-switch[aria-checked="true"] .cwl-rp-knob { transform: translateX(18px); }
.cwl-rp-foot {
  display: flex; align-items: center; gap: 12px; padding: 16px 28px; border-top: 1px solid var(--cwk-border);
}
.cwl-rp-foot-note { flex: 1 1 auto; margin: 0; color: var(--cwk-muted); font-size: 12.5px; line-height: 1.6; }
.cwl-rp-cancel.cwl-btn, .cwl-rp-cancel, .cwl-rp-save {
  flex: 0 0 auto; white-space: nowrap; height: 40px; padding: 0 20px; border-radius: var(--cwk-radius-md); font-size: 14px;
}
.cwl-btn.cwl-rp-cancel { border: 1px solid var(--cwk-border); background: var(--cwk-surface); color: var(--cwk-accent); }
.cwl-rp-body .cwl-params-error { margin: -6px 0 8px; text-align: right; }

/* 项目记忆：按计划分组，一条 policy 一张浅底卡片。 */
.cwl-memory { display: flex; flex-direction: column; gap: 12px; }
.cwl-memory-group { padding: 12px 14px; border-radius: var(--cwk-radius-md); background: var(--cwk-surface); box-shadow: 0 0 0 0.5px var(--cwk-borderSoft); }
.cwl-memory-h { margin: 0 0 8px; font-size: 12.5px; font-weight: 500; color: var(--cwk-muted); }
.cwl-memory-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.cwl-memory-item { padding: 8px 10px; border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted); }
.cwl-memory-text { margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--cwk-ink); overflow-wrap: anywhere; }
.cwl-memory-meta { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
.cwl-memory-time { color: var(--cwk-soft); font-size: 11.5px; }
.cwl-btn.cwl-memory-link {
  height: auto; padding: 0; border: 0; background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 12.5px; line-height: 1.6; text-align: left; cursor: pointer;
}
.cwl-btn.cwl-memory-link:hover:not(:disabled) { background: transparent; color: var(--cwk-accent); text-decoration: underline; }

/* 计划视图（T-0027）：标题 + 运行观测条 + 下划线标签；列表按 Feature 分组。 */
.cwl-plan-card { container-type: inline-size; padding: 14px 16px; margin-bottom: 12px; }
.cwl-plan-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; }
.cwl-plan-title { font-size: 12.5px; font-weight: 500; color: var(--cwk-muted); }
.cwl-plan-goal {
  flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cwk-ink); font-size: 12.5px;
}
.cwl-observe {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px;
  margin: 0 0 10px; padding: 8px 10px; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
}
.cwl-observe-item { display: flex; align-items: baseline; gap: 4px; min-width: 0; }
.cwl-observe-label { color: var(--cwk-muted); font-size: 11.5px; }
.cwl-observe-value { margin: 0; color: var(--cwk-ink); font-size: 12.5px; font-variant-numeric: tabular-nums; }
.cwl-plan-tabs {
  display: flex; gap: 4px; margin-bottom: 8px;
  border-bottom: 0.5px solid var(--cwk-borderSoft);
}
.cwl-plan-tab {
  height: auto; padding: 6px 8px 5px; border: 0; border-bottom: 2px solid transparent;
  border-radius: 0; background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12.5px; cursor: pointer;
}
.cwl-plan-tab:hover:not(:disabled) { background: transparent; color: var(--cwk-ink); }
.cwl-plan-tab[aria-selected="true"] { color: var(--cwk-accent); border-bottom-color: var(--cwk-accent); font-weight: 500; }
.cwl-plan-tab:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; border-radius: var(--cwk-radius-xs); }
.cwl-plan-view { min-width: 0; }
.cwl-plan-empty { margin: 8px 0; color: var(--cwk-muted); font-size: 12.5px; line-height: 1.6; }

.cwl-plan-list { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.cwl-plan-row {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) 56px 56px 34px 34px 38px 40px;
  align-items: center; gap: 4px; min-width: 0;
  padding: 4px 8px; border-radius: var(--cwk-radius-sm);
  font-size: 11.5px; color: var(--cwk-ink);
}
.cwl-plan-list-head { padding-top: 0; padding-bottom: 2px; color: var(--cwk-soft); font-size: 11px; }
.cwl-plan-group { min-width: 0; }
.cwl-plan-group-h { display: flex; align-items: baseline; gap: 8px; margin: 0 0 2px; padding: 0 8px; }
.cwl-plan-group-title { font-size: 12px; font-weight: 500; color: var(--cwk-muted); }
.cwl-plan-group-count { color: var(--cwk-soft); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.cwl-plan-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; }
.cwl-plan-rows .cwl-plan-row:hover { background: var(--cwk-surfaceMuted); }
.cwl-plan-num { color: var(--cwk-soft); font-size: 11px; font-variant-numeric: tabular-nums; }
.cwl-plan-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-plan-status { display: flex; min-width: 0; }
.cwl-plan-status .cwl-chip { height: 18px; padding: 0 5px; font-size: 10.5px; white-space: nowrap; max-width: 100%; }
.cwl-plan-col { color: var(--cwk-muted); font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-plan-col-token { text-align: right; }

/* 面板宽度不足时只留任务号、标题、状态、活跃耗时；靠容器查询，不看视口。 */
@container (max-width: 360px) {
  .cwl-plan-row { grid-template-columns: 32px minmax(0, 1fr) 58px 44px; gap: 4px; }
  .cwl-plan-col-session, .cwl-plan-col-start, .cwl-plan-col-finish, .cwl-plan-col-token { display: none; }
}

/* 甘特视图（T-0028）：左侧任务列 + 右侧时间轴；条用 div 画，不引图表库。 */
.cwl-gantt { min-width: 0; }
.cwl-gantt-scroll { overflow-x: auto; overflow-y: hidden; }
.cwl-gantt-inner { display: flex; align-items: stretch; min-width: 0; }
.cwl-gantt-labels {
  flex: 0 0 190px; width: 190px; box-sizing: border-box; padding-right: 10px;
  position: sticky; left: 0; z-index: 2; background: var(--cwk-surface);
}
.cwl-gantt-axis-spacer { height: 24px; }
.cwl-gantt-group {
  display: flex; align-items: center; height: 24px; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cwk-muted); font-size: 12px; font-weight: 500;
}
.cwl-gantt-label { display: flex; align-items: center; gap: 6px; height: 30px; min-width: 0; }
.cwl-gantt-id { flex: 0 0 auto; color: var(--cwk-soft); font-size: 11px; font-variant-numeric: tabular-nums; }
.cwl-gantt-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.cwl-gantt-time { position: relative; flex: 1 1 0; min-width: 0; }
.cwl-gantt-axis { position: relative; height: 24px; }
.cwl-gantt-tick {
  position: absolute; top: 2px; white-space: nowrap;
  color: var(--cwk-soft); font-size: 10.5px; font-variant-numeric: tabular-nums;
}
.cwl-gantt-track { position: relative; height: 30px; }
.cwl-gantt-track::before {
  content: ""; position: absolute; left: 0; right: 0; top: 50%;
  border-top: 0.5px dashed var(--cwk-borderSoft);
}
.cwl-gantt-slot { position: absolute; top: 8px; height: 14px; }
.cwl-gantt-slot .cwk-tip { display: block; height: 100%; }
.cwl-gantt-bar {
  display: block; width: 100%; height: 100%; min-width: 2px;
  box-sizing: border-box; border-radius: var(--cwk-radius-xs);
}
.cwl-gantt-bar-done { background: var(--cwk-success); }
.cwl-gantt-bar-active { background: var(--cwk-accent); }
.cwl-gantt-bar-estimated { background: var(--cwk-surface); box-shadow: inset 0 0 0 1px var(--cwk-soft); }
.cwl-gantt-bar-cancelled { background: var(--cwk-surfaceMuted); box-shadow: inset 0 0 0 1px var(--cwk-border); }
.cwl-gantt-rem {
  position: absolute; top: 10px; height: 10px; box-sizing: border-box;
  border: 1px dashed var(--cwk-accent); border-left: 0; opacity: 0.55;
}
.cwl-gantt-note {
  position: absolute; top: 8px; white-space: nowrap;
  color: var(--cwk-muted); font-size: 10.5px; text-decoration: line-through;
}
.cwl-gantt-now { position: absolute; top: 18px; bottom: 0; width: 1px; background: var(--cwk-accent); opacity: 0.85; }
.cwl-gantt-now::before {
  content: ""; position: absolute; top: 0; left: -3px;
  width: 7px; height: 7px; border-radius: 50%; background: var(--cwk-accent);
}

/* 窄面板：任务列只留任务号，时间轴横向滚动，标签列吸在左边。 */
@container (max-width: 360px) {
  .cwl-gantt-inner { min-width: 520px; }
  .cwl-gantt-labels { flex-basis: 52px; width: 52px; }
  .cwl-gantt-name { display: none; }
  .cwl-gantt-group { height: 14px; }
  .cwl-gantt-labels .cwl-gantt-group { visibility: hidden; }
}

/* 计划列表的任务行入口（T-0030）：有工作项的任务在悬停 / 聚焦时显示「打开文档」。
   绝对定位、不占网格列，既不挤掉标题，也不改既有 plan-list 截图基线。 */
.cwl-plan-row { position: relative; }
.cwl-plan-doc-action {
  position: absolute; right: 8px; top: 50%; transform: translateY(-50%);
  opacity: 0; pointer-events: none;
}
.cwl-plan-row:hover .cwl-plan-doc-action,
.cwl-plan-row:focus-within .cwl-plan-doc-action { opacity: 1; pointer-events: auto; }
.cwl-btn.cwl-plan-open {
  height: 18px; padding: 0 6px;
  font-size: 11px; white-space: nowrap;
  background: var(--cwk-surface);
}

/* 宿主右侧栏的实例标签（T-0030）：工作项标签带关闭按钮，Cowork 固定不可关。 */
.cwl-host-tab-item { display: flex; align-items: center; gap: 2px; min-width: 0; }
.cwl-host-tab-item .cwl-host-tab {
  min-width: 0; max-width: 180px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-btn.cwl-host-tab-close {
  width: 20px; height: 20px; padding: 0; flex: 0 0 auto;
  border-radius: var(--cwk-radius-xs);
  color: var(--cwk-soft); font-size: 14px; line-height: 1;
}
.cwl-btn.cwl-host-tab-close:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }

/* 工作项阅读态（T-0030）：标题行 + Markdown 正文；正文容器留给批注层。 */
.cwl-work-item {
  flex: 1; min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  background: var(--cwk-surface);
}
.cwl-work-item-head {
  flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap;
  padding: 8px 14px; border-bottom: 0.5px solid var(--cwk-borderSoft);
}
.cwl-work-item-crumb {
  flex: 1 1 200px; min-width: 0; margin: 0; display: flex; align-items: baseline;
  color: var(--cwk-muted); font-size: 12.5px; white-space: nowrap; overflow: hidden;
}
.cwl-work-item-path {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cwk-ink); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
}
.cwl-work-item-crumb-rest { flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; }
.cwl-work-item-tools { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.cwl-work-item-modes {
  display: inline-flex; padding: 2px; gap: 2px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted);
}
.cwl-btn.cwl-work-item-mode {
  height: 24px; padding: 0 10px; border: 0; border-radius: var(--cwk-radius-xs);
  background: transparent; color: var(--cwk-muted); font: inherit; font-size: 12.5px; cursor: pointer;
}
.cwl-btn.cwl-work-item-mode[aria-selected="true"] {
  background: var(--cwk-surface); color: var(--cwk-accent); box-shadow: 0 0 0 0.5px var(--cwk-border);
}
.cwl-btn.cwl-work-item-threads[aria-pressed="true"] { color: var(--cwk-accent); }
.cwl-work-item-error { margin: 0; padding: 6px 14px; color: var(--cwk-danger); font-size: 12px; }
.cwl-work-item-foot {
  flex: 0 0 auto; display: flex; align-items: center; gap: 6px;
  padding: 6px 14px; border-top: 0.5px solid var(--cwk-borderSoft);
  color: var(--cwk-muted); font-size: 12px;
}
.cwl-work-item[data-threads="hidden"] .cwl-anno-gutter,
.cwl-work-item[data-threads="hidden"] .cwl-anno-rail { visibility: hidden; }
.cwl-work-item[data-threads="hidden"] .cwl-anno-grid { grid-template-columns: minmax(0, 1fr) 0; column-gap: 0; }
.cwl-work-item-source {
  list-style: none; margin: 0 auto; padding: 0; max-width: 860px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.7; color: var(--cwk-ink);
}
.cwl-work-item-source-line { display: flex; gap: 12px; }
.cwl-work-item-source-no { flex: 0 0 28px; text-align: right; color: var(--cwk-soft); user-select: none; }
.cwl-work-item-source-line code { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
.cwl-work-item-body { flex: 1; min-height: 0; overflow: auto; padding: 16px 18px 32px; }
.cwl-work-item-md { width: 100%; max-width: 760px; margin: 0 auto; box-sizing: border-box; }
.cwl-work-item-loading { margin: 0; padding: 16px; color: var(--cwk-muted); font-size: 12.5px; }

/* MarkdownText 的排版（T-0030）：颜色走 token，字重 ≤ 500。 */
.cwl-md { color: var(--cwk-ink); font-size: 13px; line-height: 1.75; overflow-wrap: anywhere; }
.cwl-md > :first-child { margin-top: 0; }
.cwl-md > :last-child { margin-bottom: 0; }
.cwl-md h1, .cwl-md h2, .cwl-md h3, .cwl-md h4, .cwl-md h5, .cwl-md h6 {
  margin: 20px 0 8px; font-weight: 500; line-height: 1.4; color: var(--cwk-ink);
}
.cwl-md h1 { font-size: 19px; margin-top: 0; }
.cwl-md h2 { font-size: 15.5px; }
.cwl-md h3 { font-size: 13.5px; }
.cwl-md p { margin: 0 0 10px; }
.cwl-md ul, .cwl-md ol { margin: 0 0 10px; padding-left: 20px; }
.cwl-md li { margin: 2px 0; }
.cwl-md li > p { margin: 0; }
.cwl-md code {
  padding: 1px 4px; border-radius: var(--cwk-radius-xs);
  background: var(--cwk-surfaceMuted); color: var(--cwk-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}
.cwl-md pre {
  margin: 0 0 12px; padding: 10px 12px; overflow: auto;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted);
}
.cwl-md pre code { padding: 0; background: transparent; font-size: 11.5px; line-height: 1.6; }
.cwl-md blockquote {
  margin: 0 0 12px; padding: 2px 0 2px 12px;
  border-left: 2px solid var(--cwk-border); color: var(--cwk-muted);
}
.cwl-md blockquote p { margin: 0; }
.cwl-md table {
  width: 100%; border-collapse: collapse;
  margin: 0 0 12px; font-size: 12px;
}
.cwl-md th, .cwl-md td {
  padding: 5px 8px; border-bottom: 0.5px solid var(--cwk-borderSoft);
  text-align: left; vertical-align: top; overflow-wrap: anywhere;
}
.cwl-md th { background: var(--cwk-surfaceMuted); color: var(--cwk-muted); font-weight: 500; }
.cwl-md hr { margin: 14px 0; border: 0; border-top: 0.5px solid var(--cwk-borderSoft); }
.cwl-md a { color: var(--cwk-accent); text-decoration: none; }
.cwl-md a:hover { text-decoration: underline; }
.cwl-md .cwl-md-image-alt { color: var(--cwk-soft); }
`
