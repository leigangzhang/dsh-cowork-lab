---
id: T-0039
title: P6 界面：图表工作项（预览 / 分栏 / 源码、双向定位、元素批注）
from: claude
to: dsh
kind: task
phase: P6
status: claimed
writeSet: [package.json, package-lock.json, web/src/panel/diagram-view.tsx, web/src/panel/diagram-view-styles.ts, web/src/panel/work-item-tab.tsx, web/src/panel/work-item-actions.ts, web/src/panel/live.ts, web/src/styles.ts, e2e/diagram.spec.ts, e2e/__screenshots__/diagram.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0038]
created: 2026-12-06
---

## 目标

`kind: 'diagram'` 的工作项在右侧栏标签里有自己的界面（`web/src/panel/diagram-view.tsx`，WorkItemTab 按 kind 分派；markdown 的界面不动）。

1. **装包**：`npm install --save-dev --save-exact pele@1.13.0`（用户 2026-12-06 已同意；版本与 dsh-cowork 一致）。只装这一个。
2. **三种视图**（下划线标签，与 markdown 的「阅读 / 修订 / 编辑」同一套样式）：
   - 预览：Pele `render(source, { links: false, images: false, idPrefix })` 出的 SVG，用 SVG 自带的 `pele-*` 类配合 `--cwk-*` token 上色（不写裸色值）。
   - 分栏（宽屏默认）：左源码（CodeMirror，只读；编辑仍走已有 revise），右预览。窄屏（< 1200px 宽的面板）默认预览。
   - 源码：只有 CodeMirror。
3. **双向定位**（全部用核心 `diagramSourceMap` / `elementsAtLine` / `resolveDiagramElement`，不在界面里另解析 Mermaid）：
   - 点 SVG 里带 `data-id` 的节点、分组、连线 → 选中该元素（描边高亮），源码滚到 defineLine 并高亮它的全部 lines。
   - 源码光标所在行 → 高亮 elementsAtLine 的元素。
4. **错误不清空预览**：渲染失败时保留上一次成功的 SVG（降低不透明度），上方一条错误条写「第 N 行第 M 列：消息」（PeleError 的 line / column），点它跳到源码那一行。
5. **元素批注**：选中元素后详情条出现「批注」按钮 → 输入框 → `addElementAnnotation`（WorkItemActions 加对应方法）。已有元素批注在 SVG 上该元素旁画一个小圆点，点开显示讨论串（可复用 annotation-layer 的卡片组件，不改 annotation-layer.tsx 本身；需要改它就在交付里说）。文字建议（修订视图）沿用 markdown 的 SuggestionView 看源码。
6. **演示数据**：`?demo=live` 里加一份 diagram 工作项（一个 6–10 节点的流程图，含分组和带文字的连线，挂在某个任务上），再加一份源码有语法错误的版本用于错误态（可以用 `?demo=live&diagramError=1` 切换，或第二个工作项）。
7. **e2e**：`e2e/diagram.spec.ts` 覆盖：三种视图切换；点节点 → 源码高亮行；光标到行 → 节点高亮；错误态保留旧预览与错误条；加元素批注后圆点出现。截图基线：预览 / 分栏 / 错误态 × 亮 / 暗 × 宽 / 窄（darwin；linux 由云端线程补）。
8. 「转为画布」本工单不做（要另一个包 @excalidraw/mermaid-to-excalidraw，留到下一批）。

## 约束

- 界面只拼 `web/src/shared/ui/` 控件和已有面板组件；颜色只用 `var(--cwk-*)`；字重 ≤ 500；圆角只用 `var(--cwk-radius-*)`。
- 不改 `src/protocol/`、`src/core/`、规则用例；核心不够用写 protocol-gap。
- 已有 e2e 和基线不退步；只有有意改的界面才更新基线（`--update-snapshots=all` 只针对 diagram.spec.ts）。
- 共用检出：只 `git add` writeSet 里的路径和本工单文件。

## 交付

## 评审
