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
  font: inherit; font-size: 12px; font-weight: 500; cursor: pointer;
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
  border-radius: var(--cwk-radius-xs); font-size: 11px; font-weight: 500;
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

/* 只给读屏：类型名、任务号在视觉上由图标和标题表达，但 e2e 与读屏仍要读得到。 */
.cwl-sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

/* 收件箱列表（设计稿 Inbox 左栏）：白色圆角面板；胶囊标签 + 一行一项；底部键盘与排序说明。 */
.cwl-inbox {
  box-sizing: border-box; padding: 12.5px 12px 12px; border-radius: var(--cwk-radius-lg);
  background: var(--cwk-surface); color: var(--cwk-ink);
  display: flex; flex-direction: column; gap: 4px;
  font-size: 13px; line-height: 1.5;
}
.cwl-inbox:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }
.cwl-inbox-tabs { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 4px 8px; }
.cwl-btn.cwl-inbox-tab {
  height: 28px; padding: 2px 8px 0; border: 1px solid var(--cwk-border);
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surface);
  color: var(--cwk-muted); font-family: Arial, sans-serif; font-size: 11px; font-weight: 400; line-height: 1.5;
}
.cwl-btn.cwl-inbox-tab:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-btn.cwl-inbox-tab[aria-selected="true"] {
  border: 0; background: var(--cwl-selected);
  color: var(--cwl-selected-ink); font-weight: 400;
}
.cwl-btn.cwl-inbox-tab[aria-selected="true"]:hover:not(:disabled) {
  background: var(--cwl-selected); color: var(--cwl-selected-ink);
}
.cwl-inbox-empty { margin: 4px 6px 0; font-size: 12px; color: var(--cwk-soft); }
.cwl-inbox-list {
  list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px;
  flex: 1 1 auto; min-height: 0; overflow: auto;
}
.cwl-inbox-item { border-radius: var(--cwk-radius-md); background: transparent; }
.cwl-inbox-item[data-lead="true"] { background: var(--cwk-accentSoft); }
.cwl-inbox-item[data-done="true"] { opacity: 1; }
.cwl-inbox-row {
  width: 100%; display: flex; align-items: flex-start; gap: 10px; min-height: 0; padding: 10px 12px;
  border: 0; border-radius: var(--cwk-radius-md); background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 13px; line-height: 1.5; text-align: left; cursor: pointer;
}
.cwl-inbox-row:hover { background: color-mix(in srgb, var(--cwk-accent) 6%, transparent); }
.cwl-inbox-row:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-inbox-ic {
  width: 28px; height: 28px; flex: 0 0 auto; border-radius: var(--cwk-radius-xl);
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 400;
  background: var(--cwk-surfaceMuted); color: var(--cwk-muted);
}
.cwl-inbox-ic[data-tone="accent"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); }
.cwl-inbox-item[data-lead="true"] .cwl-inbox-ic[data-tone="accent"] { background: var(--cwk-surface); }
.cwl-inbox-ic[data-tone="danger"] { background: var(--cwk-dangerSoft); color: var(--cwk-danger); }
.cwl-inbox-ic[data-tone="warn"] { background: var(--cwk-warnSoft); color: var(--cwk-warn); }
.cwl-inbox-ic[data-tone="model"] { background: var(--cwk-modelSoft); color: var(--cwk-model); }
.cwl-inbox-row-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 0; }
.cwl-inbox-row-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.cwl-inbox-title {
  flex: 1 1 auto; min-width: 0; font-weight: 500; font-size: 13px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-inbox-time { margin-left: auto; flex: 0 0 auto; font-size: 11px; color: var(--cwk-soft); }
.cwl-inbox-time[data-tone="warn"] { color: var(--cwk-warn); }
.cwl-inbox-preview {
  font-size: 12px; line-height: 1.5; color: var(--cwk-muted);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-inbox-body { padding: 0 12px 12px 50px; }
.cwl-inbox-text { white-space: pre-wrap; color: var(--cwk-ink); font-size: 12px; line-height: 1.6; }
.cwl-inbox-meta { margin-top: 6px; color: var(--cwk-soft); font-size: 11px; }
.cwl-inbox-resolution { margin-top: 6px; color: var(--cwk-muted); font-size: 12px; }
.cwl-inbox-note { display: block; width: 100%; box-sizing: border-box; margin-top: 8px; background: var(--cwk-surface); }
.cwl-inbox-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 10px; }
.cwl-inbox-error {
  margin: 0 4px 4px; padding: 8px 10px; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-dangerSoft); color: var(--cwk-danger); font-size: 12px;
}
.cwl-inbox-done { margin: 4px 6px 0; color: var(--cwk-soft); font-size: 11px; }
.cwl-inbox-foot {
  margin-top: auto; padding: 10px 6px 2px; border-top: 1px solid var(--cwk-borderSoft);
  display: flex; flex-direction: column; gap: 4px;
  color: var(--cwk-soft); font-size: 12px; line-height: 1.5;
}
.cwl-inbox-notif-row {
  display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px;
  font-size: 12px; color: var(--cwk-muted);
}
.cwl-inbox-notif-dot {
  width: 6px; height: 6px; margin-top: 7px; flex: 0 0 auto;
  border-radius: var(--cwk-radius-xs); background: var(--cwk-danger);
}
.cwl-inbox-notif-dot[data-unread="true"] { background: var(--cwk-accent); }
.cwl-inbox-notif-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 运行总览的窄收件箱（Main 画板）：标题 + 计数 + 全部；首项展开成补丁卡。 */
.cwl-inbox[data-compact="true"] { padding: 0; gap: 4px; background: transparent; }
.cwl-inbox-head { display: flex; align-items: center; gap: 8px; padding: 0 4px 8px; }
.cwl-inbox-heading { font-size: 14px; font-weight: 500; color: var(--cwk-ink); }
.cwl-inbox-count {
  display: inline-flex; align-items: center; height: 20px; padding: 0 10px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-warnSoft); color: var(--cwk-warn);
  font-size: 11px; white-space: nowrap;
}
.cwl-inbox-all, .cwl-inbox-collapse {
  border: 0; padding: 0; background: transparent; color: var(--cwk-accent);
  font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-inbox-all { margin-left: auto; }
.cwl-inbox-collapse { margin-left: auto; color: var(--cwk-muted); }
.cwl-inbox-all:hover, .cwl-inbox-collapse:hover { text-decoration: underline; }

.cwl-inbox-ic-letter { font-family: Times, serif; font-size: 15px; font-weight: 500; line-height: 1; }
.cwl-inbox[data-compact="true"] .cwl-inbox-row { padding-bottom: 12px; }
.cwl-inbox[data-compact="true"] .cwl-inbox-item[data-open="true"] .cwl-inbox-row { padding-bottom: 8px; }
.cwl-inbox[data-compact="true"] .cwl-inbox-body { padding: 0 12px 10px 50px; }
.cwl-inbox[data-compact="true"] .cwl-inbox-item[data-open="true"] { margin-bottom: 2px; }
.cwl-inbox[data-compact="true"] .cwl-inbox-actions .cwl-btn[data-variant="secondary"] {
  border: 1px solid var(--cwk-border); background: var(--cwk-surface); color: var(--cwk-accent);
}
.cwl-inbox[data-compact="true"] .cwl-inbox-foot { display: none; }
.cwl-inbox[data-compact="true"] .cwl-inbox-actions { margin-top: 8px; margin-left: -38px; justify-content: flex-start; }
.cwl-inbox[data-compact="true"] .cwl-inbox-actions .cwl-btn {
  height: 30px; padding: 0 12px; border-radius: var(--cwk-radius-md); font-size: 12px;
}
.cwl-inbox-line { display: block; }
.cwl-inbox-line[data-diff] { font-family: ui-monospace, Menlo, monospace; font-size: 11px; line-height: 1.6; }
.cwl-inbox-line[data-diff="remove"] { color: var(--cwk-danger); }
.cwl-inbox-line[data-diff="add"] { color: var(--cwk-success); }

/* 计划页右下：通知区（对齐设计稿 Artboard 01） */
  margin-top: 1px; padding: 8px 4px 4px; border-top: 1px solid var(--cwk-borderSoft);
  display: flex; flex-direction: column; gap: 6px;
}
  display: flex; align-items: center; justify-content: space-between; width: 100%;
  border: 0; padding: 0 0 2px; background: transparent;
  color: var(--cwk-muted); font: inherit; font-size: 12px; font-weight: 400; cursor: pointer;
}
  width: 100%; display: flex; align-items: center; gap: 4px; position: relative;
  border: 0; padding: 0; border-radius: var(--cwk-radius-xs);
  background: transparent; color: var(--cwk-soft); font: inherit; font-size: 12px; text-align: left; cursor: pointer;
}
/* 类别点放在左侧留白里，正文与标题左对齐（Main 画板）。 */

/* 主题：一行一个主题，任务号、状态与上下文用量；标题和任务标题超长省略，不撑宽面板。 */
.cwl-topics { display: flex; flex-direction: column; gap: 8px; }
.cwl-topics-h { margin: 0; font-size: 12px; font-weight: 500; color: var(--cwk-muted); }
.cwl-topics-count { margin-left: 4px; color: var(--cwk-soft); }
.cwl-topic-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.cwl-topic-row {
  display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 36px; padding: 6px 10px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted);
  font-size: 12px; color: var(--cwk-ink);
}
.cwl-topic-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-topic-task {
  flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cwk-muted); font-size: 12px;
}
.cwl-topic-row .cwl-chip { flex-shrink: 0; }
.cwl-topic-row .cwl-chip[data-tone="neutral"] { background: var(--cwk-surface); color: var(--cwk-muted); }
.cwl-topic-context { flex-shrink: 0; color: var(--cwk-soft); font-size: 11px; font-variant-numeric: tabular-nums; }

/* Live 主题分组（P7，对齐设计稿 Artboard 02） */
.cwl-topics-live { gap: 12px; }
.cwl-topic-group { display: flex; flex-direction: column; gap: 6px; }
.cwl-topic-group-h {
  display: flex; align-items: center; gap: 6px;
  font-size: 12px; font-weight: 500; color: var(--cwk-muted);
}
.cwl-btn.cwl-topic-group-toggle {
  justify-content: flex-start; height: 26px; padding: 0 4px; width: fit-content;
  font-size: 12px; color: var(--cwk-muted);
}
.cwl-topic-chevron { margin-left: 2px; color: var(--cwk-soft); }
.cwl-topic-dot { width: 7px; height: 7px; border-radius: var(--cwk-radius-xs); background: var(--cwk-border); }
.cwl-topic-dot[data-tone="danger"] { background: var(--cwk-danger); }
.cwl-topic-dot[data-tone="ok"] { background: var(--cwk-success); }
.cwl-topic-dot[data-tone="warn"] { background: var(--cwk-warn); }
.cwl-topic-card {
  display: flex; flex-direction: column; gap: 4px; padding: 8px 10px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted);
  cursor: pointer;
}
.cwl-topic-card:hover { background: color-mix(in srgb, var(--cwk-accent) 6%, var(--cwk-surfaceMuted)); }
.cwl-topic-card-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.cwl-topic-task-id { font-size: 11px; color: var(--cwk-soft); font-variant-numeric: tabular-nums; flex-shrink: 0; }
.cwl-topic-card-top .cwl-chip { flex-shrink: 0; }
.cwl-btn.cwl-topic-inbox-btn { margin-left: auto; height: 20px; padding: 0 6px; font-size: 11px; color: var(--cwk-warn); }
.cwl-topic-card-sub { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--cwk-muted); }
.cwl-topic-summary { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-topic-meta { flex-shrink: 0; color: var(--cwk-soft); font-variant-numeric: tabular-nums; }

/* 运行参数：计划页收件箱下方的只读卡片与编辑表单；窄面板两列自适应，不撑宽。 */
.cwl-params { margin-top: 0; padding: 14px 16px; }
.cwl-params-editing { color: var(--cwk-accent); font-size: 11px; }
.cwl-params-form { display: flex; flex-direction: column; gap: 10px; }
.cwl-params-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; }
.cwl-params-field { min-width: 0; }
.cwl-params-field-wide { grid-column: 1 / -1; }
.cwl-params-field .cwl-input { width: 100%; }
.cwl-params-segments { display: flex; flex-wrap: wrap; gap: 4px; }
.cwl-params-segments .cwl-btn { padding: 0 8px; }
.cwl-params-error { margin: 2px 0 0; color: var(--cwk-danger); font-size: 11px; line-height: 1.4; }
.cwl-params-actions { display: flex; gap: 8px; }

/* 运行参数弹窗（P7，1.6.0）：设计稿 Settings.dc.html，600×1440 的整页。 */
.cwl-rp-scrim {
  position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; padding: 16px;
  background: color-mix(in srgb, var(--cwk-ink) 18%, transparent);
}
.cwl-rp-dialog {
  container-type: inline-size;
  display: flex; flex-direction: column; width: min(600px, 100%); max-height: 100%;
  background: var(--cwk-surface); color: var(--cwk-ink); border-radius: var(--cwk-radius-lg);
  box-shadow: 0 12px 40px color-mix(in srgb, var(--cwk-ink) 16%, transparent); outline: none;
  font-size: 13px; line-height: 1.5;
}
.cwl-rp-head { display: flex; align-items: center; gap: 10px; flex: 0 0 auto; padding: 16px 24px 8px; }
.cwl-rp-heading { flex: 1 1 auto; margin: 0; font-size: 18px; font-weight: 500; line-height: 1.5; }
.cwl-rp-close.cwl-icon-btn, .cwl-rp-close {
  width: 32px; height: 32px; flex: 0 0 auto; border-radius: var(--cwk-radius-md); color: var(--cwk-muted);
}
.cwl-rp-scope { display: flex; align-items: center; gap: 10px; flex: 0 0 auto; padding: 0 24px 8px; flex-wrap: wrap; }
.cwl-rp-scope-hint { color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-rp-seg {
  display: inline-flex; box-sizing: border-box; border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md); overflow: hidden;
}
.cwl-rp-seg-btn {
  display: inline-flex; align-items: center; box-sizing: border-box; padding: 6px 14px;
  border: 0; border-left: 1px solid var(--cwk-border); background: var(--cwk-surface);
  color: var(--cwk-muted); font: inherit; font-size: 13px; font-weight: 400; line-height: 1.5; cursor: pointer; white-space: nowrap;
}
.cwl-rp-seg-btn:first-child { border-left: 0; }
.cwl-rp-seg-btn[aria-selected="true"], .cwl-rp-seg-btn[aria-checked="true"] {
  background: var(--cwl-selected); color: var(--cwl-selected-ink);
}
.cwl-rp-seg-small .cwl-rp-seg-btn { padding: 6px 10px; font-size: 12px; }
.cwl-rp-seg-btn:disabled { color: var(--cwk-soft); cursor: default; }
.cwl-rp-seg-btn:focus-visible, .cwl-rp-switch:focus-visible, .cwl-rp-select:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }
.cwl-rp-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 0 24px; }
.cwl-rp-section { flex: 0 0 auto; padding: 6px 0 10px; border-bottom: 1px solid var(--cwk-borderSoft); }
.cwl-rp-section-h { margin: 0; padding: 10px 0 4px; font-size: 14px; font-weight: 500; line-height: 1.5; }
.cwl-rp-row { display: flex; align-items: center; gap: 16px; padding: 8px 0; }
.cwl-rp-text { flex: 1 1 0%; min-width: 0; display: flex; flex-direction: column; }
.cwl-rp-title { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 13px; line-height: 1.5; }
.cwl-rp-hint { color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-rp-control { flex: 0 0 auto; display: flex; align-items: center; justify-content: flex-end; gap: 16px; }
.cwl-rp-dot { width: 6px; height: 6px; flex: 0 0 auto; border-radius: 50%; background: var(--cwk-accent); }
.cwl-rp-rule {
  padding: 0 6px; border-radius: var(--cwk-radius-sm); background: var(--cwk-modelSoft); color: var(--cwk-model);
  font-size: 11px; line-height: 1.5; white-space: nowrap;
}
.cwl-rp-select {
  box-sizing: border-box; width: 168px; height: 34px; padding: 0 10px;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-ink); font: inherit; font-size: 13px;
}
.cwl-rp-select-narrow { width: auto; min-width: 110px; }
.cwl-rp-select-tiny { width: 76px; }
.cwl-rp-select:disabled { color: var(--cwk-soft); background: var(--cwl-panel-tint); }
.cwl-rp-number, .cwl-rp-time {
  box-sizing: border-box; height: 34px; padding: 0 10px;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-ink); font: inherit; font-size: 13px; font-variant-numeric: tabular-nums;
}
.cwl-rp-number { width: 76px; text-align: right; }
.cwl-rp-time { width: 120px; text-align: center; }
.cwl-rp-time:disabled { color: var(--cwk-soft); }
.cwl-rp-number:focus-visible, .cwl-rp-time:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 0; }
.cwl-rp-unit { width: 40px; flex: 0 0 auto; color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-rp-stepper { display: flex; align-items: center; gap: 16px; }
.cwl-rp-step.cwl-icon-btn, .cwl-rp-step {
  width: 30px; height: 30px; padding: 0; border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-accent); font-size: 13px;
}
.cwl-rp-step-value { width: 24px; flex: 0 0 auto; text-align: center; font-size: 15px; line-height: 1.5; font-variant-numeric: tabular-nums; }
.cwl-rp-switch {
  position: relative; width: 36px; height: 20px; flex: 0 0 auto; padding: 0; border: 0; border-radius: 999px;
  background: var(--cwk-border); cursor: pointer;
}
.cwl-rp-switch[aria-checked="true"] { background: var(--cwk-accent); }
.cwl-rp-knob {
  position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--cwk-surface);
  transition: transform 120ms ease;
}
.cwl-rp-switch[aria-checked="true"] .cwl-rp-knob { transform: translateX(16px); }
.cwl-rp-foot {
  display: flex; align-items: center; gap: 10px; flex: 0 0 auto; padding: 14px 24px; border-top: 1px solid var(--cwk-borderSoft);
}
.cwl-rp-foot-note { flex: 1 1 auto; margin: 0; color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-rp-cancel.cwl-btn, .cwl-rp-save.cwl-btn {
  flex: 0 0 auto; white-space: nowrap; box-sizing: border-box; height: 36px; padding: 0 16px;
  border-radius: var(--cwk-radius-md); font-size: 13px; font-weight: 400;
}
.cwl-rp-save.cwl-btn { padding: 0 18px; }
.cwl-btn.cwl-rp-cancel { border: 1px solid var(--cwk-border); background: var(--cwk-surface); color: var(--cwk-accent); }
.cwl-rp-body .cwl-params-error { margin: 0 0 8px; text-align: right; }

/* 窄面板：标签与控件改为上下两行，避免 600px 设计稿的单行布局挤在一起。 */
@container (max-width: 520px) {
  .cwl-rp-head { padding: 16px 16px 8px; }
  .cwl-rp-scope { padding: 0 16px 8px; }
  .cwl-rp-body { padding: 0 16px; }
  .cwl-rp-row { flex-wrap: wrap; gap: 10px; }
  .cwl-rp-text { flex: 1 1 100%; }
  .cwl-rp-control { width: 100%; justify-content: flex-start; flex-wrap: wrap; }
  .cwl-rp-foot { flex-wrap: wrap; padding: 14px 16px; }
  .cwl-rp-foot-note { flex: 1 1 100%; }
  .cwl-rp-cancel.cwl-btn { margin-left: auto; }
}

/* 项目记忆：按计划分组，一条 policy 一张浅底卡片。 */
.cwl-memory { display: flex; flex-direction: column; gap: 12px; }
.cwl-memory-group { padding: 12px 14px; border-radius: var(--cwk-radius-md); background: var(--cwk-surface); box-shadow: 0 0 0 0.5px var(--cwk-borderSoft); }
.cwl-memory-h { margin: 0 0 8px; font-size: 12px; font-weight: 500; color: var(--cwk-muted); }
.cwl-memory-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.cwl-memory-item { padding: 8px 10px; border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted); }
.cwl-memory-text { margin: 0; font-size: 12px; line-height: 1.6; color: var(--cwk-ink); overflow-wrap: anywhere; }
.cwl-memory-meta { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
.cwl-memory-time { color: var(--cwk-soft); font-size: 11px; }
.cwl-btn.cwl-memory-link {
  height: auto; padding: 0; border: 0; background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 12px; line-height: 1.6; text-align: left; cursor: pointer;
}
.cwl-btn.cwl-memory-link:hover:not(:disabled) { background: transparent; color: var(--cwk-accent); text-decoration: underline; }

/* 计划标签页：单栏（收件箱和通知在主题页）。 */
.cwl-panel-body:has(> .cwl-plan-layout) { padding: 0; display: flex; container-type: inline-size; }
.cwl-plan-layout {
  flex: 1 1 auto; min-width: 0; min-height: 0;
  display: flex; flex-direction: column; overflow: auto;
}
.cwl-plan-layout-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 14px 18px 20px; }

/* 左上：计划区单行头部 + 分段切换 [DAG | 列表 | 甘特]（对齐 PlanList / PlanGantt / PlanDag 设计稿） */
.cwl-plan-quad {
  container-type: inline-size; display: flex; flex-direction: column; gap: 14px;
  padding: 20px 24px; box-sizing: border-box;
  font-size: 13px; line-height: 1.5; color: var(--cwk-ink);
}
.cwl-plan-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.cwl-plan-head-extra { display: contents; }
.cwl-plan-head .cwl-gantt-controls { margin-left: auto; }
.cwl-plan-title {
  margin: 0; font-size: 16px; font-weight: 500; line-height: 1.5; color: var(--cwk-ink);
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.cwl-plan-seg {
  display: inline-flex; flex: 0 0 auto;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md); overflow: hidden;
  font-size: 12px; line-height: 1.5;
}
.cwl-plan-seg-btn {
  height: auto; padding: 5px 14px; border: 0; border-left: 1px solid var(--cwk-border);
  background: var(--cwk-surface); color: var(--cwk-muted);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5; cursor: pointer; white-space: nowrap;
}
.cwl-plan-seg-btn:first-child { border-left: 0; }
.cwl-plan-seg-btn:hover { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-plan-seg-btn[aria-selected="true"] {
  background: var(--cwl-selected); color: var(--cwl-selected-ink); font-weight: 400;
}
/* 运行总览（Main 画板）的紧凑计划区：外层已由计划布局留出 18px，这里不再加内边距。 */
.cwl-plan-planner { display: none; }
.cwl-plan-quad[data-overview="true"] { padding: 0; gap: 8px; }
.cwl-plan-quad[data-overview="true"] .cwl-plan-head { gap: 12px 8px; min-height: 28px; }
.cwl-plan-quad[data-overview="true"] .cwl-plan-planner {
  display: inline-flex; align-items: center; flex: none;
  height: 24px; padding: 0 10px; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted); color: var(--cwk-muted);
  font-size: 12px; line-height: 1.5; white-space: nowrap;
}
.cwl-plan-quad[data-overview="true"] .cwl-plan-seg { margin-left: auto; }
.cwl-plan-quad[data-overview="true"] .cwl-plan-seg-btn { padding: 5px 12px; }
.cwl-plan-quad[data-overview="true"] .cwl-plan-seg-btn[aria-selected="true"] {
  background: var(--cwk-accentSoft); color: var(--cwl-selected-ink);
}
.cwl-plan-quad[data-overview="true"] .cwl-plan-head-extra { display: flex; flex: 0 0 100%; min-width: 0; }
.cwl-plan-quad[data-overview="true"] .cwl-dag-controls {
  width: 100%; margin-left: 0; gap: 8px; flex-wrap: nowrap; min-height: 22px;
}
.cwl-plan-quad[data-overview="true"] .cwl-dag-chip-critical {
  height: auto; padding: 0; border: 0; background: transparent;
  gap: 8px; font-size: 12px; color: var(--cwk-muted);
}
.cwl-plan-quad[data-overview="true"] .cwl-dag-chip-critical:hover:not(:disabled) { background: transparent; color: var(--cwk-ink); }
.cwl-plan-quad[data-overview="true"] .cwl-dag-chip-critical[aria-pressed="true"] { background: transparent; color: var(--cwk-muted); }
.cwl-plan-quad[data-overview="true"] .cwl-dag-chip-patch { height: 22px; padding: 0 10px; border-radius: var(--cwk-radius-sm); font-size: 12px; }
.cwl-plan-quad[data-overview="true"] .cwl-dag-zoom { order: 1; margin-left: auto; }
.cwl-plan-quad[data-overview="true"] .cwl-dag-chip-patch { order: 2; }
.cwl-plan-quad[data-overview="true"] .cwl-dag-zoom-btn,
.cwl-plan-quad[data-overview="true"] .cwl-dag-zoom-pct { padding: 2px 10px; }
.cwl-dag-crit-detail { display: none; }
.cwl-plan-quad[data-overview="true"] .cwl-dag-crit-detail { display: inline; color: var(--cwk-muted); }

/* 计划列（非总览）：切换和工具与标题同一行；控件收紧，标题放不下时省略。 */
@container (max-width: 599px) {
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-head { flex-wrap: nowrap; gap: 8px; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-title { flex: none; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-seg-btn { padding: 5px 8px; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-crit-bar { display: none; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-head-extra { display: flex; flex: 1 1 auto; justify-content: flex-end; min-width: max-content; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-head-extra > * { flex: 1 1 auto; justify-content: flex-end; flex-wrap: nowrap; margin-left: 0; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-controls { gap: 6px; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-chip { padding: 0 8px; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-zoom-btn,
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-zoom-pct { padding: 5px 7px; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-patch-more,
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-zoom-pct,
  .cwl-plan-quad:not([data-overview="true"]) .cwl-dag-legend-more { display: none; }
}
/* 再窄就分两行：标题和切换在上，工具在下铺满整行。 */
@container (max-width: 504px) {
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-head { flex-wrap: wrap; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-title { flex: 0 1 auto; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-seg { margin-left: auto; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-head-extra { flex: 0 0 100%; min-width: 0; justify-content: flex-start; }
  .cwl-plan-quad:not([data-overview="true"]) .cwl-plan-head-extra > * { justify-content: flex-start; flex-wrap: wrap; }
}

/* 列表和甘特的头部工具不多，总览宽度下也和标题排在同一行（DAG 的工具保留第二行）。 */
.cwl-plan-quad[data-overview="true"]:not([data-view="dag"]) .cwl-plan-head { flex-wrap: nowrap; gap: 8px; }
.cwl-plan-quad[data-overview="true"]:not([data-view="dag"]) .cwl-plan-planner { display: none; }
.cwl-plan-quad[data-overview="true"]:not([data-view="dag"]) .cwl-plan-title { flex: none; }
.cwl-plan-quad[data-overview="true"]:not([data-view="dag"]) .cwl-plan-seg { margin-left: 0; }
.cwl-plan-quad:not([data-view="dag"]) .cwl-plan-head-extra {
  display: flex; flex: 1 1 auto; min-width: 0; align-items: center; justify-content: flex-start; gap: 10px;
}
.cwl-plan-quad:not([data-view="dag"]) .cwl-plan-head-extra > .cwl-gantt-eta { flex: 0 0 auto; margin-left: 0; }
.cwl-plan-quad:not([data-view="dag"]) .cwl-plan-head-extra > .cwl-gantt-controls { flex: 0 0 auto; margin-left: auto; }
.cwl-plan-quad:not([data-view="dag"]) .cwl-plan-head-extra > .cwl-pl-tools { flex: 1 1 auto; justify-content: flex-end; }
@container (max-width: 700px) {
  .cwl-plan-quad .cwl-gantt-eta-label { display: none; }
}

/* 左下：运行观测区（四卡 + 按 Feature 时间线 + 指标明细） */
.cwl-obs-section { display: flex; flex-direction: column; gap: 14px; }
.cwl-obs-head { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.cwl-obs-title { margin: 0; font-size: 13px; font-weight: 500; color: var(--cwk-ink); }
.cwl-obs-subtitle { font-size: 12px; color: var(--cwk-muted); }
.cwl-obs-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
@container (max-width: 560px) {
  .cwl-obs-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.cwl-obs-tile {
  background: var(--cwl-panel-tint); border-radius: var(--cwk-radius-lg); padding: 12px;
  display: flex; flex-direction: column; gap: 6px; min-width: 0;
}
.cwl-obs-tile-label { font-size: 11px; color: var(--cwk-soft); line-height: 1.5; }
.cwl-obs-tile-val { position: relative; top: -1px; font-size: 18px; font-weight: 500; color: var(--cwk-ink); font-variant-numeric: tabular-nums; line-height: 1.5; }
.cwl-obs-tile-sub { font-size: 11px; font-weight: 400; color: var(--cwk-soft); }
.cwl-obs-tile-health { position: relative; top: -1px; font-size: 13px; font-weight: 500; color: var(--cwk-ink); font-variant-numeric: tabular-nums; line-height: 1.5; }
.cwl-obs-warn { color: var(--cwk-warn); }
.cwl-obs-tile-meta { position: relative; top: -1px; font-size: 11px; color: var(--cwk-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.5; }
.cwl-obs-bar-track { position: relative; top: -1px; height: 4px; border-radius: var(--cwk-radius-xs); background: var(--cwk-borderSoft); overflow: hidden; }
.cwl-obs-bar-fill { height: 4px; border-radius: var(--cwk-radius-xs); background: var(--cwk-accent); }
.cwl-obs-spark { position: relative; top: -1px; width: 100%; height: 18px; fill: none; stroke: var(--cwk-accent); stroke-width: 1.5; }

.cwl-obs-timeline { display: flex; flex-direction: column; gap: 6px; margin-top: -3px; font-size: 11px; color: var(--cwk-soft); }
.cwl-obs-tl-row { display: flex; align-items: center; gap: 8px; }
.cwl-obs-tl-name { width: 64px; flex: 0 0 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--cwk-muted); line-height: 1.5; }
.cwl-obs-tl-track { flex: 1 1 auto; position: relative; height: 10px; border-radius: var(--cwk-radius-xs); background: var(--cwk-surfaceMuted); }
.cwl-obs-tl-seg { position: absolute; top: 0; height: 10px; border-radius: var(--cwk-radius-xs); background: var(--cwk-border); }
.cwl-obs-tl-seg[data-tone="running"] { background: var(--cwl-bar-run); }
.cwl-obs-tl-seg[data-tone="idle"] { background: var(--cwl-bar-run); }
.cwl-obs-tl-seg[data-tone="blocked"] { background: var(--cwl-bar-block); }
.cwl-obs-tl-seg[data-tone="awaiting_approval"] { background: var(--cwl-bar-wait); }
.cwl-obs-tl-seg[data-tone="suspect"] { background: var(--cwl-bar-wait); }
.cwl-obs-tl-seg[data-tone="done"] { background: var(--cwl-bar-done); }
.cwl-obs-tl-now { position: absolute; top: -3px; width: 2px; height: 16px; background: var(--cwk-ink); }
.cwl-obs-tl-axis { display: flex; justify-content: space-between; padding-left: 72px; font-variant-numeric: tabular-nums; color: var(--cwk-soft); line-height: 1.5; }
.cwl-obs-tl-axis-now { color: var(--cwk-ink); font-weight: 500; }

.cwl-observe {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px;
  margin: 0; padding: 0; background: transparent;
  font-size: 11px;
}
.cwl-observe-item { display: flex; align-items: baseline; gap: 4px; min-width: 0; }
.cwl-observe-label { color: var(--cwk-soft); font-size: 11px; }
.cwl-observe-value { margin: 0; color: var(--cwk-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.cwl-plan-tabs {
  display: flex; gap: 4px; margin-bottom: 8px;
  border-bottom: 0.5px solid var(--cwk-borderSoft);
}
.cwl-plan-tab {
  height: auto; padding: 6px 8px 5px; border: 0; border-bottom: 2px solid transparent;
  border-radius: 0; background: transparent; color: var(--cwk-muted);
  font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-plan-tab:hover:not(:disabled) { background: transparent; color: var(--cwk-ink); }
.cwl-plan-tab[aria-selected="true"] { color: var(--cwk-accent); border-bottom-color: var(--cwk-accent); font-weight: 500; }
.cwl-plan-tab:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; border-radius: var(--cwk-radius-xs); }
.cwl-plan-view { min-width: 0; }
.cwl-plan-empty { margin: 8px 0; color: var(--cwk-muted); font-size: 12px; line-height: 1.6; }

.cwl-plan-list { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.cwl-plan-row {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) 56px 56px 34px 34px 38px 40px;
  align-items: center; gap: 4px; min-width: 0;
  padding: 4px 8px; border-radius: var(--cwk-radius-sm);
  font-size: 11px; color: var(--cwk-ink);
}
.cwl-plan-list-head { padding-top: 0; padding-bottom: 2px; color: var(--cwk-soft); font-size: 11px; }
.cwl-plan-group { min-width: 0; }
.cwl-plan-group-h { display: flex; align-items: baseline; gap: 8px; margin: 0 0 2px; padding: 0 8px; }
.cwl-plan-group-title { font-size: 12px; font-weight: 500; color: var(--cwk-muted); }
.cwl-plan-group-count { color: var(--cwk-soft); font-size: 11px; font-variant-numeric: tabular-nums; }
.cwl-plan-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; }
.cwl-plan-rows .cwl-plan-row:hover { background: var(--cwk-surfaceMuted); }
.cwl-plan-num { color: var(--cwk-soft); font-size: 11px; font-variant-numeric: tabular-nums; }
.cwl-plan-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-plan-status { display: flex; min-width: 0; }
.cwl-plan-status .cwl-chip { height: 18px; padding: 0 5px; font-size: 10px; white-space: nowrap; max-width: 100%; }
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
  color: var(--cwk-soft); font-size: 10px; font-variant-numeric: tabular-nums;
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
  color: var(--cwk-muted); font-size: 10px; text-decoration: line-through;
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
.cwl-work-item-head-edit {
  gap: 10px;
  padding: 12px 20px;
  border-bottom: 0;
  font-size: 13px;
  line-height: 1.5;
}
.cwl-wi-edit-head-left {
  display: flex; align-items: center; gap: 10px; flex: 1 1 200px; min-width: 0; flex-wrap: wrap;
}
.cwl-wi-back {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 0; border: 0; background: transparent; color: var(--cwk-muted); cursor: pointer;
}
.cwl-wi-back:hover:not(:disabled) { color: var(--cwk-ink); }
.cwl-wi-back:disabled { opacity: 0.45; cursor: default; }
.cwl-wi-edit-title {
  margin: 0; font-size: 18px; font-weight: 500; line-height: 1.5; color: var(--cwk-ink);
}
.cwl-work-item-head-edit .cwl-work-item-path {
  color: var(--cwk-soft);
}
.cwl-wi-edit-badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 2px 8px; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-warnSoft); color: var(--cwl-warn-ink);
  font-size: 12px; font-weight: 400; line-height: 1.5;
}
.cwl-wi-edit-badge-dot {
  width: 6px; height: 6px; border-radius: 50%; background: var(--cwl-dot-warn); flex: none;
}
.cwl-work-item-crumb {
  flex: 1 1 200px; min-width: 0; margin: 0; display: flex; align-items: baseline;
  color: var(--cwk-muted); font-size: 12px; white-space: nowrap; overflow: hidden;
}
.cwl-work-item-path {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--cwk-ink); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
}
.cwl-work-item-crumb-rest { flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; }
.cwl-work-item-tools { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.cwl-work-item-modes {
  display: inline-flex; overflow: hidden;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); font-size: 12px;
}
.cwl-btn.cwl-work-item-mode {
  height: auto; padding: 4px 10px; border: 0; border-radius: 0;
  background: transparent; color: var(--cwk-muted); font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5; cursor: pointer;
}
.cwl-btn.cwl-work-item-mode + .cwl-btn.cwl-work-item-mode {
  border-left: 1px solid var(--cwk-border);
}
.cwl-btn.cwl-work-item-mode:hover:not([aria-selected="true"]) {
  background: var(--cwk-surfaceMuted); color: var(--cwk-ink);
}
.cwl-btn.cwl-work-item-mode[aria-selected="true"] {
  background: var(--cwl-selected); color: var(--cwl-selected-ink); box-shadow: none;
}
.cwl-work-item-head-edit .cwl-btn.cwl-work-item-mode {
  padding: 5px 12px;
}
.cwl-btn.cwl-work-item-threads {
  height: 28px; padding: 0 10px;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-muted); font-size: 12px; font-weight: 400;
}
.cwl-btn.cwl-work-item-threads[aria-pressed="true"] { color: var(--cwk-accent); }
.cwl-btn.cwl-work-item-confirm {
  height: 28px; padding: 0 12px;
  border: 0; border-radius: var(--cwk-radius-md);
  background: var(--cwk-accent); color: var(--cwl-on-accent); font-size: 12px; font-weight: 400;
}
.cwl-work-item-head-edit .cwl-btn.cwl-work-item-threads { height: 32px; padding: 0 12px; }
.cwl-work-item-head-edit .cwl-btn.cwl-work-item-confirm { height: 32px; padding: 0 14px; }
.cwl-work-item-error { margin: 0; padding: 6px 14px; color: var(--cwk-danger); font-size: 12px; }
.cwl-work-item-foot {
  flex: 0 0 auto; display: flex; align-items: center; gap: 12px;
  padding: 6px 14px; border-top: 0.5px solid var(--cwk-borderSoft);
  color: var(--cwk-soft); font-size: 12px; line-height: 1.5; background: var(--cwk-surface);
}
.cwl-work-item-foot-edit {
  gap: 14px; padding: 8px 20px; border-top: 1px solid var(--cwk-borderSoft);
}
.cwl-work-item-foot-live { display: inline-flex; align-items: center; gap: 6px; }
.cwl-work-item-foot .cwl-wil-live { border-radius: 50%; background: var(--cwl-dot-ok); }
/* 阅读态头部与状态行按 WorkItemSidebar 设计稿；编辑 / 图表 / 画布仍用上面的基础样式。 */
.cwl-work-item[data-mode="read"] .cwl-work-item-head {
  padding: 8px 16px; border-bottom: 1px solid var(--cwl-hairline);
}
.cwl-work-item[data-mode="read"] .cwl-work-item-crumb {
  gap: 8px; color: var(--cwk-soft); line-height: 18px;
}
.cwl-work-item[data-mode="read"] .cwl-work-item-path { color: var(--cwk-soft); }
.cwl-work-item[data-mode="read"] .cwl-work-item-modes {
  padding: 0; gap: 0; overflow: hidden;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md); background: var(--cwk-surface);
}
.cwl-work-item[data-mode="read"] .cwl-btn.cwl-work-item-mode {
  height: 26px; line-height: 18px; border: 0; border-radius: 0; background: transparent; color: var(--cwk-muted);
}
.cwl-work-item[data-mode="read"] .cwl-btn.cwl-work-item-mode + .cwl-btn.cwl-work-item-mode { border-left: 1px solid var(--cwk-border); }
.cwl-work-item[data-mode="read"] .cwl-btn.cwl-work-item-mode:hover:not([aria-selected="true"]) { background: var(--cwk-surfaceMuted); }
.cwl-work-item[data-mode="read"] .cwl-btn.cwl-work-item-mode[aria-selected="true"] {
  background: var(--cwl-selected); color: var(--cwl-selected-ink); box-shadow: none;
}
.cwl-work-item[data-mode="read"] .cwl-btn.cwl-work-item-threads {
  height: 28px; padding: 0 10px; line-height: 18px;
  border: 1px solid var(--cwk-border); border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); color: var(--cwk-accent); font-weight: 400;
}
.cwl-work-item[data-mode="read"] .cwl-btn.cwl-work-item-confirm {
  padding: 0 12px; border-radius: var(--cwk-radius-md); font-weight: 400; line-height: 18px;
}
.cwl-work-item[data-mode="read"] .cwl-work-item-foot {
  gap: 12px; padding: 8px 16px; border-top: 1px solid var(--cwk-borderSoft);
  color: var(--cwk-soft); line-height: 18px;
}
.cwl-work-item-live { display: inline-flex; align-items: center; gap: 6px; }
.cwl-work-item[data-mode="read"] .cwl-wil-live { width: 6px; height: 6px; border-radius: 50%; background: var(--cwl-dot-ok); }
.cwl-work-item-foot-hint { color: var(--cwk-soft); }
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
.cwl-work-item-body-edit { padding: 0; overflow: hidden; display: flex; background: var(--cwl-panel-tint); }
.cwl-work-item[data-mode="read"] .cwl-work-item-body { padding: 0; }
.cwl-work-item-md { width: 100%; max-width: 760px; margin: 0 auto; box-sizing: border-box; }
.cwl-work-item-loading { margin: 0; padding: 16px; color: var(--cwk-muted); font-size: 12px; }

/* MarkdownText 的排版（T-0030）：颜色走 token，字重 ≤ 500。 */
.cwl-md { color: var(--cwk-ink); font-size: 13px; line-height: 1.75; overflow-wrap: anywhere; }
.cwl-md strong, .cwl-md b { font-weight: 500; }
.cwl-md > :first-child { margin-top: 0; }
.cwl-md > :last-child { margin-bottom: 0; }
.cwl-md h1, .cwl-md h2, .cwl-md h3, .cwl-md h4, .cwl-md h5, .cwl-md h6 {
  margin: 20px 0 8px; font-weight: 500; line-height: 1.4; color: var(--cwk-ink);
}
.cwl-md h1 { font-size: 18px; margin-top: 0; }
.cwl-md h2 { font-size: 16px; }
.cwl-md h3 { font-size: 13px; }
.cwl-md p { margin: 0 0 10px; }
.cwl-md ul, .cwl-md ol { margin: 0 0 10px; padding-left: 20px; }
.cwl-md li { margin: 2px 0; }
.cwl-md li > p { margin: 0; }
.cwl-md ul.cwl-md-task-list { list-style: none; padding-left: 0; margin: 0; display: flex; flex-direction: column; gap: 2px; }
.cwl-md li.cwl-md-task-item { margin: 0; }
.cwl-md-task { display: flex; align-items: center; gap: 8px; cursor: default; }
.cwl-md-check { width: 16px; height: 16px; accent-color: var(--cwk-accent); flex: none; }
.cwl-md-check-done { color: var(--cwk-soft); text-decoration: line-through; }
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
.cwl-md pre code { padding: 0; background: transparent; font-size: 11px; line-height: 1.6; }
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
