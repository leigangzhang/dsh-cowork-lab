/**
 * 块内编辑器的样式（T-0031）。导出常量，由演示页挂上；Claude 接入时并进 `web/src/styles.ts`。
 * 规则：颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 token；编辑器不出外框阴影。
 */
export const BLOCK_EDITOR_CSS = `
.cwl-block-editor {
  position: relative; margin: 4px 0; padding: 8px 10px 10px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surfaceMuted);
}
.cwl-block-editor-toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 2px;
  margin-bottom: 6px;
}
.cwl-btn.cwl-block-editor-format {
  height: 24px; min-width: 24px; padding: 0 6px;
  font-size: 11.5px; line-height: 1;
}
.cwl-block-editor-glyph { font-size: 11.5px; font-weight: 500; }
.cwl-block-editor-glyph-bold { font-weight: 500; }
.cwl-block-editor-glyph-italic { font-style: italic; }
.cwl-block-editor-host {
  padding: 2px 8px; border-radius: var(--cwk-radius-xs);
  background: var(--cwk-surface);
}
.cwl-block-editor-footer {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  margin-top: 8px;
}
.cwl-block-editor-hint { color: var(--cwk-soft); font-size: 11px; white-space: nowrap; }
.cwl-block-editor-actions { display: flex; gap: 6px; flex-shrink: 0; }
.cwl-btn.cwl-block-editor-cancel, .cwl-btn.cwl-block-editor-save {
  height: 24px; padding: 0 10px; font-size: 11.5px;
}
.cwl-block-editor-dirty {
  position: absolute; right: 10px; bottom: 12px;
  color: var(--cwk-warn); font-size: 10.5px; pointer-events: none;
}

/* 演示页（web/src/lab/block-editor-demo.tsx）：与宿主阅读态同一套 token。 */
.cwl-lab-block-page {
  min-height: 100%; box-sizing: border-box; padding: 24px 20px 48px;
  background: var(--cwk-page); color: var(--cwk-ink);
}
.cwl-lab-block-card {
  max-width: 800px; margin: 0 auto; box-sizing: border-box;
  padding: 20px 24px 28px; border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface); box-shadow: 0 0 0 0.5px var(--cwk-borderSoft);
}
.cwl-lab-block-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 10px; margin-bottom: 4px; }
.cwl-lab-block-title { margin: 0; font-size: 16px; font-weight: 500; }
.cwl-lab-block-revision { color: var(--cwk-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.cwl-lab-block-hint { margin: 0 0 14px; color: var(--cwk-soft); font-size: 11.5px; line-height: 1.6; }
.cwl-lab-block { padding: 2px 6px; margin: 0 -6px; border-radius: var(--cwk-radius-sm); cursor: text; }
.cwl-lab-block:hover { background: var(--cwk-surfaceMuted); }
.cwl-lab-block .cwl-md > :first-child { margin-top: 0; }
.cwl-lab-block .cwl-md > :last-child { margin-bottom: 0; }
`
