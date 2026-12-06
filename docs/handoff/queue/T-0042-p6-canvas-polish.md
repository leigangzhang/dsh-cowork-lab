---
id: T-0042
title: P6 界面：画布跟随暗色主题、查看态点元素批注
from: claude
to: dsh
kind: task
phase: P6
status: claimed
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

## 评审
