---
id: T-0042
title: P6 界面：画布跟随暗色主题、查看态点元素批注
from: claude
to: dsh
kind: task
phase: P6
status: accepted
writeSet: [web/src/panel/canvas-view.tsx, web/src/panel/canvas-view-styles.ts, e2e/canvas.spec.ts, e2e/__screenshots__/canvas.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0041]
created: 2026-12-06
---

## 目标

T-0040 评审的两处遗留：

1. **暗色主题**：Excalidraw 的 `theme` 跟随壳的亮 / 暗（和其他面板读同一个主题来源）；画布容器、缩略图的底色与线色走 `--cwk-*` token。暗色基线里画布不再是白底。
2. **查看态也能批注**：查看态点一个元素（不进入编辑、不改场景）→ 选中描边 + 「批注」按钮，走 `addElementAnnotation`；点已有批注圆点照旧打开讨论串。若 `viewModeEnabled` 下拿不到点击的元素，用场景坐标对元素包围盒做命中测试（纯函数放本文件）。
3. e2e：查看态点元素加批注；暗色下画布背景不是白色（取像素或读 Excalidraw 的 theme 类）。画布基线按有意改动更新（`--update-snapshots=all` 只针对 canvas.spec.ts），交付里列出。

## 约束

- 同 T-0039。只 git add writeSet 里的路径和本工单文件。

## 交付

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`3ae047c`）

```
1..591
# tests 591
# suites 0
# pass 591
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

**npm run e2e**（`3ae047c`）

```
  178 passed (19.5s)
```

原有 176 条全部通过，`e2e/canvas.spec.ts` 新增 2 条行为（查看态批注、暗色主题）；截图仍为 12 张。

**提交**

- `3ae047c` feat(panel): follow dark theme in canvas and annotate in view mode

**更新的截图基线（darwin，4 张）**

- `e2e/__screenshots__/canvas.spec.ts/canvas-view-dark-wide-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-view-dark-narrow-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-edit-dark-wide-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-edit-dark-narrow-darwin.png`

新增基线：无（T-0040 的 12 张仍有效；亮色与缩略图态没有变化）。

代表截图：

- `e2e/__screenshots__/canvas.spec.ts/canvas-view-dark-wide-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-view-dark-narrow-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-edit-dark-wide-darwin.png`

**diff 摘要**

- `web/src/panel/canvas-view.tsx`：
  - 主题：`data-theme` 记录读到的壳主题；`MutationObserver` 监听 `body[data-ds-dark-theme]`；Excalidraw `theme` 跟随 `dark` / `light`。不再手写 `viewBackgroundColor`，交给 Excalidraw 的暗色画布（其自带 invert 滤镜），亮色仍是白底。
  - 查看态批注：新增纯函数 `hitTestCanvasElement(elements, sceneX, sceneY)`（场景坐标对包围盒，后画的优先）；阶段捕获 pointerdown / pointerup，移动 < 4px 才命中；按视口把页面坐标换算成场景坐标；选中元素画虚线框（`canvas-picked`）并复用详情条与 `addElementAnnotation`；点空白清空，点圆点 / 工具栏不影响。查看态只改选中，不写场景、不改版本。
- `web/src/panel/canvas-view-styles.ts`：查看态选中框用虚线。
- `e2e/canvas.spec.ts`：新增「查看态点元素加批注，不进入编辑也不改版本」（含点圆点打开讨论串）与「暗色主题跟随壳，Excalidraw 使用暗色画布」（断言 `data-theme=dark` 与 `.excalidraw.theme--dark`）。
- 未改 `src/protocol/`、`src/core/`、规则用例、演示数据或其他文件。

**实现说明**

- 暗色画布由 Excalidraw 的 `theme="dark"` 负责，容器 / 缩略图仍走 `--cwk-*`；没有在场景数据里写死颜色，也没有改演示元素颜色。
- 查看态命中不依赖 `viewModeEnabled` 的内部选中状态，因此不进入编辑也能批注。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。e2e 178 全过；暗色查看态截图里画布已是暗底。已知限制记入 P6.md：命中测试不处理旋转元素；暗色靠 Excalidraw 的反相滤镜，彩色元素会一起反相。
