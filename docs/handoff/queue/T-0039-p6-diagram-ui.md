---
id: T-0039
title: P6 界面：图表工作项（预览 / 分栏 / 源码、双向定位、元素批注）
from: claude
to: dsh
kind: task
phase: P6
status: accepted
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

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`0d4faec`）

```
1..591
# tests 591
# pass 591
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

**npm run e2e**（`0d4faec`）

```
  142 passed (10.1s)
```

原有 125 条全部通过，新增 `e2e/diagram.spec.ts` 17 条（5 条行为 + 12 张截图）。

**提交**

- `0d4faec` feat(panel): add diagram work item view

**新增截图基线（darwin，12 张）**

- `e2e/__screenshots__/diagram.spec.ts/diagram-preview-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-split-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-error-{light,dark}-{wide,narrow}-darwin.png`

代表截图：

- `e2e/__screenshots__/diagram.spec.ts/diagram-preview-light-wide-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-split-light-wide-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-error-light-wide-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-split-dark-narrow-darwin.png`

**diff 摘要**

- `package.json`、`package-lock.json`：`npm install --save-dev --save-exact pele@1.13.0`，只加这一个包。
- `web/src/panel/diagram-view.tsx`：预览 / 分栏 / 源码 / 修订四个下划线标签；Pele `render(source, { links: false, images: false, idPrefix })`；核心 `diagramSourceMap` / `elementsAtLine` / `resolveDiagramElement` 做 SVG ↔ 源码双向定位；渲染失败保留上一次成功的 SVG（`data-stale` 降透明度）并显示「第 N 行第 M 列：消息」错误条，点错误条跳源码行；选中元素详情条 + `addElementAnnotation` 输入；已有批注在元素旁画点，点开讨论串（回复 / 让主题修改 / 解决）；文字建议在「修订」标签沿用 `SuggestionView`。
- `web/src/panel/diagram-view-styles.ts`：Pele `--pele-*` 接 `--cwk-*` token；选中描边、错误条、详情条、元素点、讨论串样式。无裸色值、字重 ≤ 500、圆角只用 `--cwk-radius-*`。
- `web/src/panel/work-item-tab.tsx`：`kind === 'diagram'` 分派到 `DiagramView`；标题行抽成 `WorkItemHead`，markdown 的阅读 / 修订 / 编辑不变。
- `web/src/panel/work-item-actions.ts`：`WorkItemActions` 加 `addElementAnnotation`（以 `user` 身份写命令）。
- `web/src/panel/live.ts`：T3 的图表工作项 W2（7 节点、2 分组、3 条带文字连线）；一条文字建议会把源码改坏（用于错误态保留旧预览）；`?demo=live&diagramError=1` 时 W2 直接是错误源码。建议用固定 `suggestionId`，不占 `newSuggestionId` 序号，避免 W1 既有 e2e 的 SG 编号变化。
- `web/src/styles.ts`：挂入 `DIAGRAM_CSS`。
- `e2e/diagram.spec.ts` + 12 张 darwin 基线。
- 未改 `src/protocol/`、`src/core/`、规则用例；未改 `annotation-layer.tsx`（讨论串用现有 `cwl-anno-*` 样式类自行拼，卡片未导出所以没有直接复用组件）。

**实现说明（默认视图）**

「分栏（宽屏默认）」按工作项面板自身宽度判断（ResizeObserver，≥1200px 自动分栏，用户手动切过后不再覆盖）。lab 宿主右侧栏在 1440 / 1024 视口下约 490 / 360px，都 < 1200，所以两种视口默认都是预览；分栏截图由 e2e 显式点「分栏」生成。宿主把工作项标签放宽到 ≥1200px 时会自动进入分栏。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。独立复跑 check 591 / 591、e2e 142 全过；改动都在 writeSet；看了分栏（亮宽）与错误态（暗宽）截图，三种视图、错误不清空预览符合工单。两个小问题并进 T-0040：演示图表路径用了 `.md`（应为 `.mmd`）；单栏预览时 SVG 放得过大，应与分栏一样按容器宽度适配（只缩不放）。
