/**
 * 批注层与修订视图样式（P4，Claude）。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 * 高亮走 CSS Custom Highlight（::highlight），不改宿主渲染的 DOM。
 */
export const ANNOTATION_CSS = `
.cwl-anno { min-width: 0; }
.cwl-anno-grid {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 184px;
  column-gap: 16px;
}
.cwl-anno[data-layout="rail"] .cwl-anno-grid { grid-template-columns: minmax(0, 1fr) 24px; column-gap: 6px; }
.cwl-anno-doc { min-width: 0; }
.cwl-anno-doc .cwl-work-item-md { margin: 0; }

::highlight(cwl-anno) { background-color: color-mix(in srgb, var(--cwk-warn) 16%, transparent); }
::highlight(cwl-anno-active) { background-color: color-mix(in srgb, var(--cwk-warn) 32%, transparent); }
::highlight(cwl-anno-sugg) {
  color: var(--cwk-danger);
  background-color: var(--cwk-dangerSoft);
  text-decoration: line-through;
  text-decoration-color: var(--cwk-danger);
}
.cwl-anno-ins-inline {
  position: absolute;
  z-index: 1;
  transform: translateY(-100%);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  padding: 0 4px;
  border-radius: var(--cwk-radius-xs);
  background: var(--cwk-successSoft);
  color: var(--cwk-success);
  font-size: 11.5px;
  line-height: 16px;
  text-decoration: underline;
  pointer-events: none;
}
.cwl-anno-doc[data-suggestions] .cwl-work-item-md p,
.cwl-anno-doc[data-suggestions] .cwl-work-item-md li { line-height: 2.2; }
.cwl-anno-summary {
  margin: 0 0 12px;
  padding: 8px 10px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-border);
  font-size: 12.5px;
  line-height: 1.5;
}
.cwl-anno-gutter .cwl-anno-summary { position: absolute; left: 0; right: 0; margin: 0; box-sizing: border-box; transition: top 120ms ease-out; }
.cwl-anno-summary-text { margin: 2px 0 6px; color: var(--cwk-ink); overflow-wrap: anywhere; }

.cwl-anno-gutter { position: relative; }
.cwl-anno-card {
  position: absolute;
  left: 0;
  right: 0;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-border);
  font-size: 12.5px;
  line-height: 1.5;
  cursor: pointer;
  transition: top 120ms ease-out;
}
.cwl-anno-card:hover:not([data-active]) { box-shadow: 0 0 0 0.5px var(--cwk-border), 0 1px 4px color-mix(in srgb, var(--cwk-ink) 10%, transparent); }
.cwl-anno-card[data-active] {
  cursor: default;
  box-shadow: 0 0 0 1px var(--cwk-accent), 0 2px 10px color-mix(in srgb, var(--cwk-ink) 12%, transparent);
  z-index: 2;
}
.cwl-anno-card[data-floating], .cwl-anno-list .cwl-anno-card { position: static; }
.cwl-anno-list .cwl-anno-card { margin-top: 8px; }
.cwl-anno-float { position: absolute; right: 0; width: min(300px, 100%); z-index: 3; }

.cwl-anno-rail { position: relative; }
.cwl-anno-marker-slot { position: absolute; left: 0; }
.cwl-anno-marker {
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-warnSoft);
  color: var(--cwk-warn);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.cwl-anno-marker[data-kind="suggestion"] { background: var(--cwk-accentSoft); color: var(--cwk-accent); }
.cwl-anno-marker[aria-pressed="true"] { background: var(--cwk-warn); color: var(--cwk-surface); }
.cwl-anno-marker[data-kind="suggestion"][aria-pressed="true"] { background: var(--cwk-accent); }
.cwl-anno-marker:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }

.cwl-anno-toolbar {
  position: absolute;
  z-index: 4;
  display: flex;
  gap: 2px;
  padding: 2px;
  transform: translate(-50%, calc(-100% - 6px));
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-border), 0 2px 10px color-mix(in srgb, var(--cwk-ink) 14%, transparent);
  white-space: nowrap;
}

.cwl-anno-comment + .cwl-anno-comment { margin-top: 8px; }
.cwl-anno-comment-head { display: flex; align-items: baseline; gap: 6px; margin: 0; }
.cwl-anno-author { font-weight: 500; color: var(--cwk-ink); }
.cwl-anno-time { color: var(--cwk-soft); font-size: 11.5px; }
.cwl-anno-body { margin: 2px 0 0; color: var(--cwk-ink); overflow-wrap: anywhere; }
.cwl-anno-more { margin: 4px 0 0; color: var(--cwk-muted); font-size: 11.5px; }
.cwl-anno-quote {
  margin: 0 0 6px;
  padding: 2px 6px;
  border-radius: var(--cwk-radius-xs);
  background: var(--cwk-surfaceMuted);
  color: var(--cwk-muted);
  font-size: 12px;
}
.cwl-anno-quote[data-struck="true"] { text-decoration: line-through; }
.cwl-anno-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.cwl-anno-tags:empty { display: none; }
.cwl-anno-linked {
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: var(--cwk-radius-xs);
  background: var(--cwk-surfaceMuted);
}
.cwl-anno-linked-head { margin: 0; color: var(--cwk-muted); font-size: 11.5px; }
.cwl-anno-diff { margin: 2px 0 0; overflow-wrap: anywhere; }
.cwl-anno-del {
  color: var(--cwk-danger);
  background: var(--cwk-dangerSoft);
  text-decoration: line-through;
  border-radius: var(--cwk-radius-xs);
}
.cwl-anno-ins {
  color: var(--cwk-success);
  background: var(--cwk-successSoft);
  text-decoration: none;
  border-radius: var(--cwk-radius-xs);
}
.cwl-anno-diff .cwl-anno-ins { margin-left: 2px; }
.cwl-anno-rationale { margin: 4px 0 0; color: var(--cwk-muted); font-size: 12px; }
.cwl-anno-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; }
.cwl-anno-compose { margin-top: 8px; }
.cwl-anno-compose .cwl-input, .cwl-anno-card > .cwl-input { width: 100%; box-sizing: border-box; margin-top: 6px; }
.cwl-anno-error { margin: 4px 0 0; color: var(--cwk-danger); font-size: 12px; }

.cwl-anno-footer { margin-top: 24px; display: flex; flex-direction: column; gap: 12px; max-width: 420px; }
.cwl-anno-list-title { margin: 0; color: var(--cwk-muted); font-size: 12px; font-weight: 500; }
.cwl-anno-list-toggle { align-self: flex-start; }

.cwl-sugg { max-width: 760px; margin: 0 auto; }
.cwl-sugg-list { list-style: none; margin: 0 0 16px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.cwl-sugg-item {
  padding: 8px 10px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  font-size: 12.5px;
  line-height: 1.5;
}
.cwl-sugg-item[data-selected="true"] { box-shadow: 0 0 0 1px var(--cwk-accent); }
.cwl-sugg-source {
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  color: var(--cwk-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.cwl-sugg-source [data-selected="true"] { box-shadow: 0 0 0 1px var(--cwk-accent); }
.cwl-edit-doc { max-width: 760px; margin: 0 auto; }
.cwl-edit-block {
  margin: 4px -8px;
  padding: 4px 8px;
  border-radius: var(--cwk-radius-xs);
  cursor: text;
}
.cwl-edit-block:hover:not([data-disabled]) { background: var(--cwk-surfaceMuted); }
.cwl-edit-block:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }
.cwl-edit-block[data-disabled] { cursor: default; }
`
