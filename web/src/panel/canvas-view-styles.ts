/**
 * 画布工作项样式（P6，T-0040）。颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 --cwk-radius-*。
 * Excalidraw 自带样式由 canvas-view 以文本引入挂一次 <style>，这里只管外壳、缩略图、建议和批注覆盖层。
 */
export const CANVAS_CSS = `
.cwl-work-item-body-canvas { padding: 0; overflow: hidden; display: flex; }
.cwl-canvas { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.cwl-canvas-modes { flex: 0 0 auto; padding: 0 16px; }
.cwl-canvas-body {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column; gap: 10px;
  padding: 12px 16px 16px;
  overflow: hidden;
}
.cwl-canvas-banner {
  flex: 0 0 auto;
  padding: 6px 10px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-warnSoft); color: var(--cwk-warn);
  font-size: 12px; line-height: 1.5;
}
.cwl-canvas-banner[data-tone="danger"] { background: var(--cwk-dangerSoft); color: var(--cwk-danger); }

.cwl-canvas-layout {
  flex: 1; min-height: 0;
  display: grid; gap: 12px;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
}
.cwl-canvas-layout[data-layout="right"] {
  grid-template-columns: minmax(0, 1fr) 240px;
  grid-template-rows: minmax(0, 1fr);
}
.cwl-canvas-stage {
  position: relative;
  min-width: 0; min-height: 280px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: inset 0 0 0 0.5px var(--cwk-borderSoft);
  overflow: hidden;
}
.cwl-canvas-stage .excalidraw { height: 100%; }
.cwl-canvas-thumb {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  padding: 20px;
  background: var(--cwk-surface);
}
.cwl-canvas-thumb svg { width: 100%; height: 100%; }
.cwl-canvas-thumb-empty { color: var(--cwk-muted); font-size: 12px; }

.cwl-canvas-dots, .cwl-canvas-highlights { position: absolute; inset: 0; pointer-events: none; }
.cwl-canvas-dots { z-index: 5; }
.cwl-canvas-highlights { z-index: 4; }
.cwl-canvas-dot-slot { position: absolute; transform: translate(-50%, -50%); }
.cwl-canvas-dot {
  width: 18px; height: 18px;
  padding: 0;
  border: 0; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-warn); color: var(--cwk-surface);
  font: inherit; font-size: 10px; font-weight: 500;
  box-shadow: 0 0 0 2px var(--cwk-surface);
  pointer-events: auto;
  cursor: pointer;
}
.cwl-canvas-dot[data-resolved="true"] { background: var(--cwk-soft); }
.cwl-canvas-dot[aria-pressed="true"] { background: var(--cwk-accent); }
.cwl-canvas-dot:hover { background: color-mix(in srgb, var(--cwk-warn) 82%, var(--cwk-ink)); }
.cwl-canvas-dot:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }
.cwl-canvas-highlight {
  position: absolute;
  border: 2px solid var(--cwk-accent);
  border-radius: var(--cwk-radius-xs);
  background: color-mix(in srgb, var(--cwk-accent) 7%, transparent);
}
.cwl-canvas-picked { border-style: dashed; }

.cwl-canvas-detail {
  position: absolute; left: 10px; top: 10px; z-index: 6;
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  max-width: calc(100% - 20px);
  padding: 5px 8px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-border), 0 2px 8px color-mix(in srgb, var(--cwk-ink) 12%, transparent);
  font-size: 12px;
}
.cwl-canvas-detail-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--cwk-ink); }
.cwl-canvas-detail-label { color: var(--cwk-muted); overflow-wrap: anywhere; }

.cwl-canvas-compose {
  position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 7;
  display: flex; flex-direction: column; gap: 8px;
  padding: 10px 12px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-border), 0 2px 10px color-mix(in srgb, var(--cwk-ink) 14%, transparent);
}
.cwl-canvas-compose-title { margin: 0; color: var(--cwk-muted); font-size: 12px; font-weight: 500; }
.cwl-canvas-compose .cwl-input { width: 100%; box-sizing: border-box; }
.cwl-canvas-compose-actions { display: flex; gap: 6px; }
.cwl-canvas-error-text { margin: 0; color: var(--cwk-danger); font-size: 12px; }

.cwl-canvas-suggestions {
  min-height: 0;
  overflow: auto;
  display: flex; flex-direction: column; gap: 8px;
}
.cwl-canvas-layout[data-layout="bottom"] .cwl-canvas-suggestions { max-height: 220px; }
.cwl-canvas-suggestions-h {
  display: flex; align-items: baseline; gap: 6px;
  margin: 0; font-size: 12px; font-weight: 500; color: var(--cwk-muted);
}
.cwl-canvas-suggestions-count { color: var(--cwk-soft); font-weight: 400; }
.cwl-canvas-sugg {
  padding: 8px 10px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  font-size: 12px; line-height: 1.5;
}
.cwl-canvas-sugg[data-hover="true"] { box-shadow: inset 0 0 0 1px var(--cwk-accent); }
.cwl-canvas-sugg-head { display: flex; align-items: baseline; gap: 6px; margin: 0; }
.cwl-canvas-sugg-title { font-weight: 500; color: var(--cwk-ink); }
.cwl-canvas-sugg-meta { color: var(--cwk-soft); font-size: 11px; }
.cwl-canvas-sugg-rationale { margin: 2px 0 0; color: var(--cwk-muted); overflow-wrap: anywhere; }
.cwl-canvas-sugg-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; }
.cwl-canvas-sugg-stale { margin: 4px 0 0; }

.cwl-canvas-threads {
  position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 7;
  max-height: 48%;
  overflow: auto;
  padding: 10px 12px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surface);
  box-shadow: 0 0 0 0.5px var(--cwk-border), 0 2px 10px color-mix(in srgb, var(--cwk-ink) 14%, transparent);
}
.cwl-canvas-threads-h { display: flex; align-items: baseline; gap: 8px; margin: 0; }
.cwl-canvas-threads-title { font-size: 12.5px; font-weight: 500; color: var(--cwk-ink); }
.cwl-canvas-threads-close { margin-left: auto; }
.cwl-canvas-thread { margin-top: 8px; padding-top: 8px; border-top: 0.5px solid var(--cwk-borderSoft); }
.cwl-canvas-thread:first-of-type { margin-top: 4px; padding-top: 0; border-top: 0; }
.cwl-canvas-thread .cwl-anno-comment + .cwl-anno-comment { margin-top: 6px; }
.cwl-canvas-thread .cwl-anno-actions { margin-top: 8px; }
.cwl-canvas-thread .cwl-input { width: 100%; box-sizing: border-box; margin-top: 6px; }
.cwl-canvas-thread-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.cwl-canvas-thread-tags:empty { display: none; }

.cwl-canvas-error {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column; gap: 8px;
  padding: 12px;
  border-radius: var(--cwk-radius-sm);
  background: var(--cwk-dangerSoft); color: var(--cwk-danger);
  font-size: 12.5px; line-height: 1.5;
}
.cwl-canvas-error-title { font-weight: 500; }
.cwl-canvas-error-message { color: var(--cwk-muted); overflow-wrap: anywhere; }
.cwl-canvas-hint { color: var(--cwk-soft); font-size: 11.5px; }
`
