/**
 * 画布工作项样式（P6，T-0040；设计稿 Excalidraw.dc.html 对齐）。
 * 颜色只用 var(--cwk-*) / var(--cwl-*)；字重 ≤ 500；圆角只用 --cwk-radius-*（圆点/徽标除外）。
 * Excalidraw 自带样式由 canvas-view 以文本引入挂一次 <style>，这里只管外壳、缩略图、侧栏与批注覆盖层。
 */
export const CANVAS_CSS = `
.cwl-work-item-body-canvas { padding: 0; overflow: hidden; display: flex; }
.cwl-canvas {
  flex: 1; min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  background: var(--cwk-surface);
  color: var(--cwk-ink);
  font-size: 13px; line-height: 1.5;
}

/* 顶部栏：返回 + 标题 + 路径 + 模式分段 + 确认 + 导出 */
.cwl-canvas-head {
  flex: 0 0 auto;
  display: flex; align-items: center; gap: 10px;
  padding: 12px 20px;
  background: var(--cwk-surface);
  min-width: 0;
  flex-wrap: wrap; /* 窄栏放不下时整组工具换行，不把标题挤没 */
}
.cwl-canvas-back {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 0; border: 0; background: transparent;
  color: var(--cwk-muted); cursor: pointer; flex: 0 0 auto;
}
.cwl-canvas-back:hover:not(:disabled) { color: var(--cwk-ink); }
.cwl-canvas-back:disabled { opacity: 0.45; cursor: default; }
.cwl-canvas-back:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; border-radius: var(--cwk-radius-xs); }
.cwl-canvas-title {
  margin: 0; font-size: 18px; font-weight: 500; line-height: 1.5;
  color: var(--cwk-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  min-width: min(6em, 100%);
}
.cwl-canvas-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px; color: var(--cwk-soft);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
}
.cwl-canvas-head-tools {
  margin-left: auto; flex: 0 0 auto;
  display: flex; align-items: center; gap: 8px;
}
.cwl-canvas-mode-seg {
  display: inline-flex;
  border: 1px solid var(--cwk-border);
  border-radius: var(--cwk-radius-md);
  overflow: hidden;
  font-size: 12px;
}
.cwl-canvas-mode-btn {
  padding: 5px 12px;
  border: 0; border-radius: 0;
  background: transparent;
  color: var(--cwk-muted);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5;
  cursor: pointer;
}
.cwl-canvas-mode-btn + .cwl-canvas-mode-btn { border-left: 1px solid var(--cwk-border); }
.cwl-canvas-mode-btn[aria-selected="true"] {
  background: var(--cwl-selected);
  color: var(--cwl-selected-ink);
}
.cwl-canvas-mode-btn:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }
.cwl-canvas-head-btn {
  height: 32px; padding: 0 12px;
  border-radius: var(--cwk-radius-md);
  border: 1px solid var(--cwk-border);
  background: var(--cwk-surface);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5;
  color: var(--cwk-accent);
  cursor: pointer;
}
.cwl-canvas-head-btn:hover:not(:disabled) { background: var(--cwk-surfaceMuted); }
.cwl-canvas-head-btn:disabled { opacity: 0.55; cursor: default; }
.cwl-canvas-confirm-btn { color: var(--cwk-muted); }
.cwl-canvas-export-wrap { position: relative; display: inline-flex; }
.cwl-canvas-export-menu {
  position: absolute; top: calc(100% + 4px); right: 0; z-index: 20;
  min-width: 120px; padding: 4px;
  border-radius: var(--cwk-radius-md);
  background: var(--cwk-surface);
  box-shadow: 0 4px 16px color-mix(in srgb, var(--cwk-ink) 22%, transparent), 0 0 0 0.5px var(--cwk-borderSoft);
  display: flex; flex-direction: column;
}
.cwl-canvas-export-item {
  border: 0; background: transparent; color: var(--cwk-ink);
  font: inherit; font-size: 12px; text-align: left;
  padding: 6px 10px; border-radius: var(--cwk-radius-sm); cursor: pointer;
}
.cwl-canvas-export-item:hover { background: var(--cwk-surfaceMuted); }

/* 主体：画布舞台 + 右侧 300px 侧栏 */
.cwl-canvas-body {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column;
  border-top: 1px solid var(--cwk-borderSoft);
  overflow: hidden;
}
.cwl-canvas-banner {
  flex: 0 0 auto;
  padding: 6px 16px;
  border-bottom: 1px solid var(--cwk-borderSoft);
  background: var(--cwk-warnSoft); color: var(--cwk-warn);
  font-size: 12px; line-height: 1.5;
}
.cwl-canvas-banner[data-tone="danger"] { background: var(--cwk-dangerSoft); color: var(--cwk-danger); }

.cwl-canvas-layout {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column;
}
.cwl-canvas-layout[data-layout="right"] {
  flex-direction: row;
}
.cwl-canvas-stage {
  position: relative;
  flex: 1; min-width: 0; min-height: 220px;
  background-color: var(--cwl-canvas-bg);
  background-image: radial-gradient(var(--cwl-canvas-dot) 1px, transparent 1px);
  background-size: 20px 20px;
  overflow: hidden;
}
.cwl-canvas-stage .excalidraw { height: 100%; --default-bg-color: transparent; }
/* 隐藏 Excalidraw 自带工具栏/菜单/提示/缩放条，改用自有 token 组件渲染；保留画布交互与素材库侧栏。 */
.cwl-canvas-stage .excalidraw .App-top-bar,
.cwl-canvas-stage .excalidraw .App-bottom-bar,
.cwl-canvas-stage .excalidraw .App-toolbar-container,
.cwl-canvas-stage .excalidraw .App-toolbar,
.cwl-canvas-stage .excalidraw .shapes-section,
.cwl-canvas-stage .excalidraw .layer-ui__wrapper__top-right,
.cwl-canvas-stage .excalidraw .HintViewer,
.cwl-canvas-stage .excalidraw .App-menu_top__left,
.cwl-canvas-stage .excalidraw .selected-shape-actions {
  display: none !important;
}
.cwl-canvas-stage .excalidraw .layer-ui__wrapper__footer {
  position: fixed !important;
  left: -9999px !important;
  visibility: hidden !important;
  pointer-events: none !important;
}

/* 自有悬浮工具条、属性面板与缩放/撤销栏（对齐 Excalidraw.dc.html） */
.cwl-canvas-fl {
  background: var(--cwk-surface);
  border-radius: var(--cwk-radius-md);
  box-shadow: 0 1px 4px color-mix(in srgb, var(--cwk-ink) 24%, transparent);
}
.cwl-canvas-toolbar {
  position: absolute; left: 50%; top: 14px; transform: translateX(-50%);
  z-index: 6;
  display: flex; align-items: center; gap: 2px; padding: 4px;
  max-width: calc(100% - 28px);
  overflow-x: auto;
}
.cwl-canvas-tl {
  width: 34px; height: 34px; flex: none;
  border: 0; background: transparent;
  border-radius: var(--cwk-radius-sm);
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--cwk-muted);
  font: inherit; font-size: 13px; font-weight: 400; line-height: 1;
  cursor: pointer; padding: 0;
}
.cwl-canvas-tl:hover:not(:disabled) { background: var(--cwk-surfaceMuted); color: var(--cwk-ink); }
.cwl-canvas-tl[aria-pressed="true"] {
  background: var(--cwl-canvas-tool-active-bg);
  color: var(--cwl-canvas-tool-active-ink);
}
.cwl-canvas-tl:disabled { opacity: 0.45; cursor: default; }
.cwl-canvas-tl:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }
.cwl-canvas-tl-text { font-size: 15px; }
.cwl-canvas-tool-sep {
  width: 1px; height: 20px; flex: none;
  background: var(--cwk-borderSoft);
  margin: 0 4px;
}
.cwl-canvas-mermaid-btn {
  height: 30px; padding: 0 10px; flex: none;
  border: 0; border-radius: var(--cwk-radius-sm);
  background: var(--cwk-surfaceMuted);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5;
  color: var(--cwk-ink);
  white-space: nowrap;
  cursor: default;
}

.cwl-canvas-props {
  position: absolute; left: 14px; top: 80px; z-index: 6;
  width: 220px; box-sizing: border-box;
  padding: 12px;
  display: flex; flex-direction: column; gap: 10px;
  font-size: 12px; line-height: 1.5;
}
.cwl-canvas-props-label { padding-bottom: 4px; font-size: 12px; color: var(--cwk-soft); }
.cwl-canvas-swatch-row { display: flex; gap: 6px; align-items: center; }
.cwl-canvas-sw {
  width: 22px; height: 22px; padding: 0; border: 0;
  border-radius: 6px;
  display: inline-block; cursor: pointer; flex: none;
}
.cwl-canvas-sw[data-bordered="true"] { box-shadow: inset 0 0 0 1px var(--cwk-border); }
.cwl-canvas-sw[aria-pressed="true"] {
  box-shadow: 0 0 0 2px var(--cwk-surface), 0 0 0 3.5px var(--cwl-canvas-accent);
}
.cwl-canvas-sw:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }
.cwl-canvas-pill-row { display: flex; flex-wrap: wrap; gap: 6px; }
.cwl-canvas-pill {
  padding: 2px 8px; border: 0; border-radius: 6px;
  background: var(--cwk-surfaceMuted); color: var(--cwk-ink);
  font: inherit; font-size: 12px; font-weight: 400; line-height: 1.5;
  cursor: pointer;
}
.cwl-canvas-pill[aria-pressed="true"] {
  background: var(--cwl-canvas-tool-active-bg);
  color: var(--cwl-canvas-tool-active-ink);
}
.cwl-canvas-pill:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: 1px; }
.cwl-canvas-props-note { color: var(--cwk-soft); font-size: 12px; line-height: 1.5; }
.cwl-canvas-props-detail {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--cwk-borderSoft);
  font-size: 11px; line-height: 1.4;
}
.cwl-canvas-props-detail-meta {
  display: flex; align-items: center; gap: 4px;
  min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.cwl-canvas-props-detail .cwl-canvas-detail-id { font-size: 11px; color: var(--cwk-soft); }
.cwl-canvas-props-detail .cwl-canvas-detail-label {
  font-size: 11px; color: var(--cwk-muted);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

.cwl-canvas-zoombar {
  position: absolute; left: 14px; bottom: 14px; z-index: 6;
  display: flex; align-items: center; gap: 2px; padding: 2px;
  font-size: 12px; line-height: 1.5;
}
.cwl-canvas-zoom-val {
  width: 44px; padding: 0; border: 0; background: transparent;
  color: var(--cwk-ink); font: inherit; font-size: 12px;
  text-align: center; cursor: pointer;
}
.cwl-canvas-zoom-sep {
  width: 1px; height: 20px; flex: none;
  background: var(--cwk-borderSoft);
  margin: 0 2px;
}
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
.cwl-canvas-dot-slot { position: absolute; transform: translate(0, -50%); }
.cwl-canvas-dot {
  width: 22px; height: 22px;
  padding: 0; border: 0;
  border-radius: 50% 50% 50% 0;
  background: var(--cwl-dot-warn); color: var(--cwk-surface);
  font: inherit; font-size: 11px; font-weight: 400; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center;
  pointer-events: auto;
  cursor: pointer;
}
.cwl-canvas-dot[data-resolved="true"] { background: var(--cwk-soft); }
.cwl-canvas-dot[aria-pressed="true"] { background: var(--cwk-accent); }
.cwl-canvas-dot:hover { filter: brightness(0.92); }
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

/* 右侧栏（宽屏 300px，窄屏底部 240px） */
.cwl-canvas-side {
  flex: none;
  box-sizing: border-box;
  padding: 12px 14px;
  display: flex; flex-direction: column; gap: 12px;
  background: var(--cwk-surface);
  border-top: 1px solid var(--cwk-borderSoft);
  max-height: 240px;
  overflow: hidden;
}
.cwl-canvas-layout[data-layout="right"] .cwl-canvas-side {
  width: 329px;
  max-height: none;
  border-top: 0;
  border-left: 1px solid var(--cwk-borderSoft);
}
.cwl-canvas-side-tabs {
  flex: 0 0 auto;
  display: flex; gap: 4px; align-items: center;
  border-bottom: 1px solid var(--cwk-borderSoft);
}
.cwl-canvas-side-tab {
  padding: 6px 10px;
  border: 0; border-radius: 0;
  background: transparent;
  color: var(--cwk-muted);
  font: inherit; font-size: 13px; font-weight: 400; line-height: 1.5;
  cursor: pointer;
}
.cwl-canvas-side-tab:hover { color: var(--cwk-ink); }
.cwl-canvas-side-tab[aria-selected="true"] {
  color: var(--cwk-accent);
  font-weight: 500;
  border-bottom: 3px solid var(--cwk-accent);
}
.cwl-canvas-side-tab:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; border-radius: var(--cwk-radius-xs); }

.cwl-canvas-side-list {
  flex: 1; min-height: 0;
  overflow: auto;
  display: flex; flex-direction: column; gap: 12px;
  margin: -2px;
  padding: 2px;
}
.cwl-canvas-card {
  background: var(--cwk-surface);
  border-radius: var(--cwk-radius-lg);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--cwk-ink) 20%, transparent);
  padding: 12px 14px;
  display: flex; flex-direction: column; gap: 8px;
  font-size: 13px; line-height: 1.5;
}
.cwl-canvas-card[data-active="true"] {
  box-shadow: 0 0 0 2px var(--cwl-dot-warn), 0 2px 6px color-mix(in srgb, var(--cwk-ink) 16%, transparent);
}
.cwl-canvas-card[data-hover="true"] {
  box-shadow: 0 0 0 1.5px var(--cwk-accent), 0 2px 6px color-mix(in srgb, var(--cwk-ink) 16%, transparent);
}
.cwl-canvas-card-head {
  display: flex; align-items: center; gap: 8px;
  font-size: 12px; line-height: 1.5;
}
.cwl-canvas-av {
  width: 22px; height: 22px; border-radius: 50%; flex: none;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 10px; font-weight: 400; color: var(--cwk-surface);
  background: var(--cwk-accent);
}
.cwl-canvas-av[data-author="user"] { background: var(--cwk-danger); }
.cwl-canvas-card-author { font-weight: 500; color: var(--cwk-ink); white-space: nowrap; }
.cwl-canvas-card-meta {
  font-size: 12px; color: var(--cwk-soft);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
}
.cwl-canvas-card-body { margin: 0; font-size: 13px; line-height: 1.5; color: var(--cwk-ink); overflow-wrap: anywhere; }
.cwl-canvas-card-reply { display: flex; flex-direction: column; gap: 8px; }
.cwl-canvas-reply-input {
  width: 100%; box-sizing: border-box;
  background: var(--cwk-surfaceMuted);
  border: 0; border-radius: var(--cwk-radius-md);
  padding: 8px 12px;
  color: var(--cwk-ink);
  font: inherit; font-size: 12px; line-height: 1.5;
}
.cwl-canvas-reply-input::placeholder { color: var(--cwk-soft); }
.cwl-canvas-reply-input:focus-visible { outline: 2px solid var(--cwk-accent); outline-offset: -2px; }
.cwl-canvas-card-links { display: flex; align-items: center; gap: 12px; font-size: 12px; }
.cwl-canvas-link-btn {
  padding: 0; border: 0; background: transparent;
  color: var(--cwk-accent); font: inherit; font-size: 12px; cursor: pointer;
}
.cwl-canvas-link-btn:hover:not(:disabled) { text-decoration: underline; }
.cwl-canvas-link-btn:disabled { opacity: 0.45; cursor: default; }
.cwl-canvas-link-muted { color: var(--cwk-muted); }
.cwl-canvas-sugg-stale { align-self: flex-start; }
.cwl-canvas-stale-group { display: flex; flex-direction: column; gap: 8px; }
.cwl-canvas-suggestions-h {
  display: flex; align-items: baseline; gap: 6px;
  margin: 0; font-size: 12px; font-weight: 500; color: var(--cwk-muted);
}

.cwl-canvas-side-foot {
  margin-top: auto; flex: 0 0 auto;
  padding-top: 8px;
  border-top: 1px solid var(--cwk-borderSoft);
  display: flex; flex-direction: column; gap: 4px;
  font-size: 12px; line-height: 1.5; color: var(--cwk-soft);
}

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
.cwl-canvas-threads-title { font-size: 12px; font-weight: 500; color: var(--cwk-ink); }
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
  font-size: 12px; line-height: 1.5;
}
.cwl-canvas-error-title { font-weight: 500; }
.cwl-canvas-error-message { color: var(--cwk-muted); overflow-wrap: anywhere; }
.cwl-canvas-hint { color: var(--cwk-soft); font-size: 11px; }
`
