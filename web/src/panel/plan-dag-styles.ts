/**
 * DAG 视图样式（P3，Claude 写）。React Flow 的结构样式（base.css，不含主题）经构建以文本引入，
 * 它自己的 --xy-* 颜色变量全部改指到 --cwk-* token；节点、边、详情条的外观都在这里。
 * 规则：颜色只用 var(--cwk-*)；字重 ≤ 500；圆角只用 var(--cwk-radius-*)。
 */
import FLOW_BASE_CSS from '@xyflow/react/dist/base.css'

export const DAG_CSS = `
${FLOW_BASE_CSS}
.cwl-dag { display: flex; flex-direction: column; gap: 8px; }
.cwl-dag-canvas {
  position: relative; border-radius: var(--cwk-radius-md); background: var(--cwk-surfaceMuted); overflow: hidden;
  --xy-background-color: transparent;
  --xy-edge-stroke: var(--cwk-border);
  --xy-edge-stroke-width: 1.25;
  --xy-edge-stroke-selected: var(--cwk-accent);
  --xy-node-color: var(--cwk-ink);
  --xy-node-border: 0;
  --xy-node-border-selected: 0;
  --xy-handle-background-color: transparent;
  --xy-selection-background-color: var(--cwk-accentSoft);
  --xy-selection-border: 1px solid var(--cwk-accent);
}
.cwl-dag-canvas .react-flow__node { padding: 0; border: 0; background: transparent; box-shadow: none; }
.cwl-dag-canvas .react-flow__node:focus-visible { outline: none; }
.cwl-dag-canvas .react-flow__node:focus-visible .cwl-dag-node { outline: 2px solid var(--cwk-accent); outline-offset: 2px; }
.cwl-dag-handle { width: 1px; height: 1px; min-width: 0; min-height: 0; border: 0; background: transparent; opacity: 0; }

.cwl-dag-node {
  box-sizing: border-box; width: 184px; height: 76px; padding: 8px 10px; line-height: 1.35;
  display: flex; flex-direction: column; gap: 2px;
  border-radius: var(--cwk-radius-sm); background: var(--cwk-surface); color: var(--cwk-ink);
  box-shadow: inset 3px 0 0 var(--cwk-border); cursor: pointer;
}
.cwl-dag-node[data-tone="accent"] { box-shadow: inset 3px 0 0 var(--cwk-accent); }
.cwl-dag-node[data-tone="ok"] { box-shadow: inset 3px 0 0 var(--cwk-success); }
.cwl-dag-node[data-tone="warn"] { box-shadow: inset 3px 0 0 var(--cwk-warn); }
.cwl-dag-node[data-tone="danger"] { box-shadow: inset 3px 0 0 var(--cwk-danger); }
.cwl-dag-node[data-tone="model"] { box-shadow: inset 3px 0 0 var(--cwk-model); }
.cwl-dag-node[data-status="cancelled"] { color: var(--cwk-muted); }
.cwl-dag-node[data-selected="true"] { background: var(--cwk-accentSoft); }
.cwl-dag-node[data-dim="true"] { opacity: 0.45; }
.cwl-dag-node-h { display: flex; align-items: center; gap: 6px; min-width: 0; }
.cwl-dag-node-id { font-size: 11.5px; color: var(--cwk-muted); font-variant-numeric: tabular-nums; }
.cwl-dag-node-h .cwl-chip { margin-left: auto; flex-shrink: 0; }
.cwl-dag-node-title { font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cwl-dag-node[data-status="cancelled"] .cwl-dag-node-title { text-decoration: line-through; }
.cwl-dag-node-meta { font-size: 11.5px; color: var(--cwk-muted); font-variant-numeric: tabular-nums; }

.cwl-dag-canvas .cwl-dag-edge .react-flow__edge-path { stroke: var(--cwk-border); }
.cwl-dag-canvas .cwl-dag-edge-feature .react-flow__edge-path { stroke-dasharray: 4 4; }
.cwl-dag-canvas .cwl-dag-edge-hot .react-flow__edge-path { stroke: var(--cwk-accent); stroke-width: 1.75; }

.cwl-dag-hint { margin: 0; font-size: 12px; color: var(--cwk-muted); }
.cwl-dag-detail { padding: 10px 12px; border-radius: var(--cwk-radius-md); background: var(--cwk-surfaceMuted); }
.cwl-dag-detail-h { display: flex; align-items: center; gap: 8px; min-width: 0; margin-bottom: 6px; }
.cwl-dag-detail-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; }
.cwl-dag-detail-h .cwl-btn { flex-shrink: 0; height: 24px; padding: 0 8px; }
.cwl-dag-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 4px 12px; margin: 0; }
.cwl-dag-fact { display: flex; gap: 6px; min-width: 0; font-size: 12px; }
.cwl-dag-fact dt { color: var(--cwk-muted); flex-shrink: 0; }
.cwl-dag-fact dd { margin: 0; color: var(--cwk-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }

/* P5 补丁预览 */
.cwl-dag-patch {
  display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap;
  padding: 6px 8px 6px 10px; border-radius: var(--cwk-radius-md); background: var(--cwk-warnSoft);
}
.cwl-dag-patch-title { flex: 1 1 200px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; color: var(--cwk-ink); }
.cwl-dag-patch-counts { font-size: 12px; color: var(--cwk-muted); font-variant-numeric: tabular-nums; }
.cwl-dag-patch .cwl-btn { flex-shrink: 0; height: 26px; padding: 0 10px; }
.cwl-dag-node[data-diff="added"] { outline: 1.5px dashed var(--cwk-success); outline-offset: -1.5px; background: var(--cwk-successSoft); }
.cwl-dag-node[data-diff="changed"] { outline: 1.5px solid var(--cwk-warn); outline-offset: -1.5px; }
.cwl-dag-node[data-diff="removed"] { opacity: 0.55; outline: 1.5px dashed var(--cwk-danger); outline-offset: -1.5px; }
.cwl-dag-node[data-diff="removed"] .cwl-dag-node-title { text-decoration: line-through; }
.cwl-dag-node[data-diff] .cwl-dag-node-meta { color: var(--cwk-ink); }
.cwl-dag-canvas .cwl-dag-edge-added .react-flow__edge-path { stroke: var(--cwk-success); stroke-width: 1.75; }
.cwl-dag-canvas .cwl-dag-edge-removed .react-flow__edge-path { stroke: var(--cwk-danger); stroke-dasharray: 3 3; opacity: 0.7; }

/* P7 设计稿对齐：工具条、关键路径、图例、可点依赖 */
.cwl-dag-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.cwl-dag-zoom { display: inline-flex; align-items: center; gap: 4px; }
.cwl-btn.cwl-dag-tool-btn { height: 24px; padding: 0 8px; font-size: 11.5px; font-weight: 400; }
.cwl-btn.cwl-dag-tool-btn[aria-pressed="true"] { background: var(--cwk-warnSoft); color: var(--cwk-warn); font-weight: 500; }
.cwl-dag-zoom-pct { min-width: 36px; text-align: center; font-size: 11.5px; color: var(--cwk-muted); font-variant-numeric: tabular-nums; }
.cwl-dag-node[data-critical="true"] { outline: 1.5px solid var(--cwk-warn); outline-offset: -1.5px; }
.cwl-dag-canvas .cwl-dag-edge-critical .react-flow__edge-path { stroke: var(--cwk-warn); stroke-width: 2; }
.cwl-dag-legend { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; font-size: 11.5px; color: var(--cwk-muted); }
.cwl-dag-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.cwl-dag-legend-dot { width: 7px; height: 7px; border-radius: var(--cwk-radius-xs); background: var(--cwk-border); }
.cwl-dag-legend-dot[data-tone="ok"] { background: var(--cwk-success); }
.cwl-dag-legend-dot[data-tone="accent"] { background: var(--cwk-accent); }
.cwl-dag-legend-dot[data-tone="model"] { background: var(--cwk-model); }
.cwl-dag-legend-dot[data-tone="danger"] { background: var(--cwk-danger); }
.cwl-dag-legend-note { margin-left: auto; color: var(--cwk-soft); }
.cwl-dag-links { display: flex; flex-wrap: wrap; gap: 4px; }
.cwl-dag-link {
  border: 0; padding: 0 5px; border-radius: var(--cwk-radius-xs);
  background: var(--cwk-surface); color: var(--cwk-accent); font: inherit; font-size: 11.5px; cursor: pointer;
}
.cwl-dag-link:hover { background: var(--cwk-accentSoft); }
.cwl-dag-fact-wide { grid-column: 1 / -1; }
`
