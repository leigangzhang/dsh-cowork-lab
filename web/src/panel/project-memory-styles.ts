/**
 * 项目记忆（T-0049）样式。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 *
 * 宽面板（容器 ≥ 600px）：左侧分类导航 + 右侧滚动区，卡片用共享的 .cwl-card（白底、0.5px 边）。
 * 窄面板（< 600px）：导航改成顶部一行下划线标签，说明文字留在标签下方。
 * 容器是面板 body（在 :has 规则里设 container-type），所以按面板实际宽度切换，不按窗口宽度。
 */
export const PROJECT_MEMORY_CSS = `
.cwl-panel-body:has(> .cwl-mem) { padding: 0; display: flex; container-type: inline-size; }
.cwl-mem { flex: 1; min-width: 0; min-height: 0; display: grid; grid-template-columns: 190px minmax(0, 1fr); }

.cwl-mem-nav { display: flex; flex-direction: column; gap: 0; padding: 14px 10px; border-right: 0.5px solid var(--cwk-borderSoft); overflow: auto; }
.cwl-mem-nav-list { display: flex; flex-direction: column; gap: 2px; }
.cwl-btn.cwl-mem-nav-item {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  width: 100%; height: auto; padding: 8px 10px; border: 0;
  border-radius: var(--cwk-radius-sm); background: transparent;
  color: var(--cwk-ink); font: inherit; font-size: 13px; font-weight: 400;
  text-align: left; cursor: pointer;
}
.cwl-btn.cwl-mem-nav-item:not([aria-pressed="true"]):hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-btn.cwl-mem-nav-item:not([aria-pressed="true"]) { color: var(--cwk-ink); }
.cwl-btn.cwl-mem-nav-item[aria-pressed="true"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); font-weight: 500; }
.cwl-mem-nav-count { flex: 0 0 auto; color: var(--cwk-soft); font-size: 12px; font-variant-numeric: tabular-nums; }
.cwl-btn.cwl-mem-nav-item[aria-pressed="true"] .cwl-mem-nav-count { color: var(--cwk-accent); }
.cwl-mem-note { margin: 14px 2px 0; color: var(--cwk-muted); font-size: 12px; line-height: 1.7; }

.cwl-mem-main { min-width: 0; min-height: 0; overflow: auto; padding: 14px 18px 28px; }
.cwl-mem-section { margin-top: 24px; }
.cwl-mem-section:first-child { margin-top: 0; }
.cwl-mem-section-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 10px; }
.cwl-mem-h { margin: 0; color: var(--cwk-ink); font-size: 15px; font-weight: 500; line-height: 1.4; }
.cwl-mem-section-note { color: var(--cwk-muted); font-size: 12px; }
.cwl-mem-cards { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }

.cwl-card.cwl-mem-card { display: flex; flex-direction: column; gap: 6px; }
/* 决策卡片同时带旧的 .cwl-memory-item（studio.spec 按它计数），外观覆盖回和其它卡片一致。 */
.cwl-card.cwl-mem-card.cwl-memory-item {
  padding: 12px 14px; border-radius: var(--cwk-radius-md); background: var(--cwk-surface);
}
.cwl-mem-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.cwl-mem-card-title { flex: 1; min-width: 0; margin: 0; color: var(--cwk-ink); font-size: 13px; font-weight: 400; line-height: 1.6; overflow-wrap: anywhere; }
.cwl-mem-card-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; color: var(--cwk-soft); font-size: 11.5px; line-height: 1.6; }
.cwl-mem-card-meta .cwl-chip { height: 18px; font-size: 11px; }
.cwl-mem-card .cwl-btn.cwl-memory-link { color: var(--cwk-accent); }

.cwl-mem-empty { margin: 0; padding: 8px 2px; color: var(--cwk-muted); font-size: 12.5px; line-height: 1.6; }
.cwl-mem-placeholder {
  margin: 0; padding: 12px 14px; border: 1px dashed var(--cwk-border);
  border-radius: var(--cwk-radius-md); color: var(--cwk-muted); font-size: 12.5px; line-height: 1.7;
}

@container (max-width: 599px) {
  .cwl-mem { display: flex; flex-direction: column; }
  .cwl-mem-nav { flex: 0 0 auto; padding: 0 8px; border-right: 0; border-bottom: 0.5px solid var(--cwk-borderSoft); overflow: visible; }
  .cwl-mem-nav-list { flex-direction: row; gap: 0; overflow-x: auto; border-bottom: 0.5px solid var(--cwk-borderSoft); }
  .cwl-btn.cwl-mem-nav-item {
    flex: 0 0 auto; width: auto; padding: 10px 4px 8px;
    border-radius: 0; border-bottom: 2px solid transparent; font-size: 12.5px;
  }
  .cwl-btn.cwl-mem-nav-item:not([aria-pressed="true"]):hover:not(:disabled) { background: transparent; color: var(--cwk-ink); }
  .cwl-btn.cwl-mem-nav-item[aria-pressed="true"]:hover:not(:disabled) { background: transparent; }
  .cwl-btn.cwl-mem-nav-item[aria-pressed="true"] { background: transparent; border-bottom-color: var(--cwk-accent); }
  .cwl-mem-nav-count { margin-left: 0; font-size: 11.5px; }
  .cwl-mem-note { margin: 8px 0 8px; }
  .cwl-mem-main { flex: 1; min-height: 0; overflow: auto; padding: 12px 14px 24px; }
  .cwl-mem-section { margin-top: 20px; }
  .cwl-mem-h { font-size: 14px; }
}
`

/**
 * 挂一次样式。styles.ts 的汇总表不在 T-0049 的 writeSet 里，所以这份样式跟着组件模块注入；
 * 用 data 标记保证热重载 / 重复 import 时只有一个 style 标签。
 */
export function ensureProjectMemoryStyles(): void {
  if (typeof document === 'undefined') return
  if (document.querySelector('style[data-cwl-css="project-memory"]') !== null) return
  const tag = document.createElement('style')
  tag.dataset.cwlCss = 'project-memory'
  tag.textContent = PROJECT_MEMORY_CSS
  document.head.appendChild(tag)
}
