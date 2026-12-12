/**
 * 设计稿补充颜色变量（--cwl-*），覆盖 18 个 --cwk-* 角色之外的颜色，亮暗各一套。
 * 依据：design/README.md。除本文件与 web/src/styles.ts 的宿主 token 覆盖外，别处不写裸色值。
 */
export const DESIGN_TOKENS_CSS = `
body {
  --cwl-selected: #d3e3fd;
  --cwl-selected-ink: #0b3f9e;
  --cwl-panel-tint: #f8fafd;
  --cwl-hairline: #f0f0f0;
  --cwl-grid: #eef0f3;
  --cwl-row-tint: #f5f8ff;
  --cwl-dot-ok: #1e8e3e;
  --cwl-dot-warn: #f9ab00;
  --cwl-dot-danger: #d93025;
  --cwl-dot-idle: #9aa0a6;
  --cwl-bar-run: #a8c7fa;
  --cwl-bar-done: #81c995;
  --cwl-bar-wait: #fdd663;
  --cwl-bar-idle: #feefc3;
  --cwl-bar-block: #f6aea9;
  --cwl-model: #6941c6;
  --cwl-model-soft: #efedff;
  --cwl-edge: #a8abaf;
  --cwl-node-queued: #fcfcfd;
  --cwl-node-queued-border: #dadce0;
  --cwl-warn-ink: #7a4100;
  --cwl-on-accent: #ffffff;
  --cwl-shadow-card: 0 1px 2px rgba(60, 64, 67, 0.15);
  --cwl-shadow-float: 0 1px 3px rgba(60, 64, 67, 0.25);
  --cwl-shadow-toolbar: 0 2px 8px rgba(60, 64, 67, 0.3);
  --cwl-shadow-active-drop: 0 2px 6px rgba(60, 64, 67, 0.2);
  --cwl-canvas-bg: #fbfbfc;
  --cwl-canvas-dot: #dadce0;
  --cwl-canvas-tool-active-bg: #e0dfff;
  --cwl-canvas-tool-active-ink: #4a47b1;
  --cwl-canvas-accent: #6965db;
}
body[data-ds-dark-theme] {
  --cwl-selected: #1e3a5f;
  --cwl-selected-ink: #a8c7fa;
  --cwl-panel-tint: #1a1e26;
  --cwl-hairline: #252a33;
  --cwl-grid: #262b33;
  --cwl-row-tint: #1b2230;
  --cwl-dot-ok: #4ade80;
  --cwl-dot-warn: #fbbf24;
  --cwl-dot-danger: #f87171;
  --cwl-dot-idle: #8b93a1;
  --cwl-bar-run: #3b6db3;
  --cwl-bar-done: #2e7d47;
  --cwl-bar-wait: #9c7417;
  --cwl-bar-idle: #4d3d16;
  --cwl-bar-block: #8c2d26;
  --cwl-model: #b692f6;
  --cwl-model-soft: #261d3f;
  --cwl-edge: #5f6672;
  --cwl-node-queued: #1e222b;
  --cwl-node-queued-border: #333a47;
  --cwl-warn-ink: #fcd34d;
  --cwl-on-accent: #ffffff;
  --cwl-shadow-card: 0 1px 2px rgba(0, 0, 0, 0.4);
  --cwl-shadow-float: 0 1px 4px rgba(0, 0, 0, 0.5);
  --cwl-shadow-toolbar: 0 2px 10px rgba(0, 0, 0, 0.55);
  --cwl-shadow-active-drop: 0 2px 8px rgba(0, 0, 0, 0.45);
  --cwl-canvas-bg: #14171d;
  --cwl-canvas-dot: #2b313c;
  --cwl-canvas-tool-active-bg: #2d2a5e;
  --cwl-canvas-tool-active-ink: #c7c4ff;
  --cwl-canvas-accent: #9490ff;
}
`
