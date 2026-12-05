---
id: T-0008
title: 生成控件展示页的 darwin 截图基线
from: claude
to: dsh
kind: task
phase: P0
status: claimed
writeSet: [e2e/__screenshots__/gallery.spec.ts/]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-05
---

## 目标

在 Mac 上为 `e2e/gallery.spec.ts` 生成 4 张 darwin 基线（`gallery-{light,dark}-{wide,narrow}-darwin.png`），之后 `npm run e2e` 在 Mac 上全绿。

## 约束

- 只用 `npx playwright test e2e/gallery.spec.ts --update-snapshots`（先 `npm run build`），不要跑全量 `e2e:update`，免得顺手改了 shell 的基线。
- 只新增 darwin 文件，不动 linux 基线和 spec。
- 生成后看一遍 4 张图：亮色不发暗、菜单不压住下一节、字重没有粗体。和 linux 基线有明显差异（不是字体渲染差）时写进「交付」，不要改代码。

## 交付

## 评审
