---
id: T-0008
title: 生成控件展示页的 darwin 截图基线
from: claude
to: dsh
kind: task
phase: P0
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 生成四张 darwin 基线（只新增 darwin，linux 基线与 spec 未动）。提交 `b6329c9`：
  - `e2e/__screenshots__/gallery.spec.ts/gallery-light-wide-darwin.png`
  - `e2e/__screenshots__/gallery.spec.ts/gallery-light-narrow-darwin.png`
  - `e2e/__screenshots__/gallery.spec.ts/gallery-dark-wide-darwin.png`
  - `e2e/__screenshots__/gallery.spec.ts/gallery-dark-narrow-darwin.png`
- 生成方式按约束：`npm run build` 后 `npx playwright test e2e/gallery.spec.ts --update-snapshots`，没有跑全量 `e2e:update`（shell 基线未动）。
- 看过 4 张图：亮色是浅灰蓝底、白色面板，没有发暗；菜单在自己的卡片内展开，没压住「加载与空状态」一节；页面没有粗体字（字重检查用例也通过）。
- 与 linux 基线对比：图像宽度一致，darwin 高度比 linux 多 1px（宽 1253 vs 1252，窄 1293 vs 1292），是字体渲染差异，布局与换行一致；未改代码。
- 验收 1（accept：`npm run check`）：

```
1..167
# tests 167
# suites 0
# pass 167
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 418.935583
```

- 验收 2（accept：`npm run e2e`）：

```
  15 passed (3.6s)
```

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：b6329c9 只新增 4 张 darwin 基线，linux 基线与 spec 未动。
- 看过 light-narrow-darwin：布局与 linux 一致，菜单不压下一节。Mac 上 500 字重（PingFang Medium）看起来比 linux 粗，属于字体差异，符合字重 ≤ 500 的规则，不改。
