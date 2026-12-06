---
id: T-0040
title: P6 界面：画布工作项（Excalidraw 查看 / 编辑、按元素建议、元素批注）
from: claude
to: dsh
kind: task
phase: P6
status: accepted
writeSet: [web/src/panel/diagram-view.tsx, web/src/panel/diagram-view-styles.ts, e2e/diagram.spec.ts, e2e/__screenshots__/diagram.spec.ts, package.json, package-lock.json, scripts/build.mjs, web/src/panel/canvas-view.tsx, web/src/panel/canvas-view-styles.ts, web/src/panel/work-item-tab.tsx, web/src/panel/work-item-actions.ts, web/src/panel/live.ts, web/src/styles.ts, web/index.html, e2e/canvas.spec.ts, e2e/__screenshots__/canvas.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0039]
created: 2026-12-06
---

## 目标

`kind: 'canvas'` 的工作项界面（`web/src/panel/canvas-view.tsx`，WorkItemTab 按 kind 分派）。

1. **装包**：`npm install --save-dev --save-exact @excalidraw/excalidraw@0.18.1`（用户 2026-12-06 已同意；与 dsh-cowork 一致）。参考 dsh-cowork 的 `src/client/work-item/viewers/canvas.tsx`（只读参考，不改它）：CSS 以文本引入挂一次 `<style>`；`window.EXCALIDRAW_ASSET_PATH` 指向本地，字体不走外网（e2e 不能有外网请求）。
2. **查看 / 编辑两态**（下划线标签）：查看 = `viewModeEnabled`；编辑 = 可编辑，用户改动后 800ms 防抖调 `reviseCanvas({ baseRevision: 打开时的版本, text: serializeAsJSON(...) })`；返回的 `conflicts` 非空时提示条「N 个元素两边都改了，用了你的版本」；`mergedFrom` 非 null 时用新版本重载场景但保留视口。只在用户真的交互后才保存（打开不写版本）。
3. **缩略图秒开**：Excalidraw 懒加载；加载完成前先显示由场景元素画的轻量 SVG 缩略图（矩形 / 椭圆 / 文字的包围盒即可，纯函数放在本文件里），Excalidraw 就绪后替换。
4. **按元素建议**：右侧（窄屏在下方）列出 `elementSuggestions` 中 open 的：作者、理由、「改 N 处」；悬停一条时在画布上用 Excalidraw 的选中 / 高亮标出涉及的元素；「接受」「拒绝」调 `resolveSuggestion`。stale 的显示为「已失效」并不可操作。
5. **元素批注**：选中一个元素 → 「批注」→ `addElementAnnotation`；批注圆点画在元素包围盒右上角（覆盖层，随画布平移缩放更新）；stale 的批注列在「元素已删除」分组里。「让主题修改」沿用已有 askTopic。
6. **演示数据**：`?demo=live` 加一份 canvas 工作项（6–10 个元素，含文字），预置一条 open 的按元素建议和一条元素批注。
7. **T-0039 遗留（顺手修）**：演示图表工作项路径改成 `.mmd`；图表单栏预览的 SVG 按容器宽度适配（只缩不放），与分栏一致。为此 writeSet 加了 `web/src/panel/diagram-view.tsx`、`diagram-view-styles.ts` 和图表基线目录；图表基线按有意改动更新并在交付里列出。
8. **e2e**：`e2e/canvas.spec.ts` 覆盖：缩略图先出现、再换成画布；查看 / 编辑切换；接受建议后版本 + 1、元素改变；拒绝；加元素批注。截图基线：查看态（含建议列表）/ 编辑态 / 缩略图态 × 亮 / 暗 × 宽 / 窄（darwin）。Excalidraw 的随机种子、光标闪烁等不稳定因素要在测试里固定或遮罩。

## 约束

- 同 T-0039（控件、token、字重、圆角；不改协议与核心；基线只更新本 spec；只 git add writeSet）。
- `scripts/build.mjs` 只在 Excalidraw 打包确实需要时改（例如字体资源复制），在交付里说明。

## 交付

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`aead35d`）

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

**npm run e2e**（`aead35d`）

```
  160 passed (17.7s)
```

原有 142 条全部通过，新增 `e2e/canvas.spec.ts` 18 条（6 条行为 + 12 张截图）。

**提交**

- `aead35d` feat(panel): add Excalidraw canvas work item view

**新增截图基线（darwin，12 张）**

- `e2e/__screenshots__/canvas.spec.ts/canvas-view-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-edit-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-thumbnail-{light,dark}-{wide,narrow}-darwin.png`

代表截图：

- `e2e/__screenshots__/canvas.spec.ts/canvas-view-light-wide-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-edit-light-wide-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-thumbnail-dark-narrow-darwin.png`
- `e2e/__screenshots__/canvas.spec.ts/canvas-view-dark-narrow-darwin.png`

**更新的截图基线（darwin，12 张；T-0039 第 7 条有意改动）**

- `e2e/__screenshots__/diagram.spec.ts/diagram-preview-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-split-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-error-{light,dark}-{wide,narrow}-darwin.png`

代表截图：

- `e2e/__screenshots__/diagram.spec.ts/diagram-preview-light-wide-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-split-light-wide-darwin.png`
- `e2e/__screenshots__/diagram.spec.ts/diagram-error-light-wide-darwin.png`

**diff 摘要**

- `package.json`、`package-lock.json`：`npm install --save-dev --save-exact @excalidraw/excalidraw@0.18.1`；锁文件新增 Excalidraw 及其 mermaid 等传递依赖，并把部分已锁定的下载地址统一到官方 registry。
- `scripts/build.mjs`：加 `conditions: ['production']`（Excalidraw 的 CSS 导出只有 development / production 条件，没有 default）；把 `@excalidraw/excalidraw/dist/prod/fonts` 复制到 `web/dist/excalidraw-assets/fonts`，供本地服务提供。esbuild 原本已有 `loader: { '.css': 'text' }`，没有新增。
- `web/src/panel/canvas-view.tsx`：Excalidraw 懒加载 + 450ms 最短缩略图展示；缩略图纯函数按元素包围盒画 SVG（矩形 / 椭圆 / 文字）；查看（`viewModeEnabled`）/ 编辑两态；编辑改动 800ms 防抖调 `reviseCanvas`，只在真正改过元素后保存；`conflicts` 提示条；`mergedFrom` 时按新版本重载并保留视口；按元素建议列表（open / stale，悬停框选涉及元素，接受 / 拒绝）；元素批注圆点随平移缩放更新、讨论串（回复 / 让主题修改 / 解决）；元素已删除的批注单独分组。
- `web/src/panel/canvas-view-styles.ts`：画布舞台、缩略图、建议、圆点、高亮、讨论串样式；颜色只用 `--cwk-*`，圆角只用 `--cwk-radius-*`，字重 ≤ 500。
- `web/src/panel/work-item-tab.tsx`：`kind === 'canvas'` 分派到 `CanvasView`；标题行的待处理建议数把 `elementSuggestions` 也算进去；markdown / diagram 分支不动。
- `web/src/panel/work-item-actions.ts`：`WorkItemActions` 加 `reviseCanvas`。
- `web/src/panel/live.ts`：T2 的画布工作项 W3（9 个元素，含文字、两个箭头），固定 id 的按元素建议 `SG-canvas-demo` 与元素批注 `TH-canvas-demo`（不占运行时序号）；`?demo=live&canvasThumbnail=1` 停在缩略图态。
- `web/src/styles.ts`：挂入 `CANVAS_CSS`。
- `web/src/panel/diagram-view-styles.ts`：T-0039 第 7 条——单栏预览改为按容器宽高适配、只缩不放（长图不再超出视口），与分栏共用同一套容器约束。
- `e2e/canvas.spec.ts`：`page.route` 拦截所有非本机请求并 abort，`afterEach` 断言外网请求为空；固定初始视口、短路缩略图、等待 `document.fonts.ready`，避免 Excalidraw 的加载 / 字体 / 视口抖动。

**T-0039 两处小修**

- 演示图表路径改为 `docs/p6-runtime-flow.mmd`。
- 单栏预览的 SVG 按容器宽高适配（只缩不放），分栏不变；12 张图表基线按有意改动更新。

**实现说明**

- lab 宿主右侧栏宽约 490 / 360px，`< 900px`，所以建议列表在画布下方；组件在面板 ≥900px 时切到右侧一栏。
- 查看态用 `viewModeEnabled`（只平移缩放、不选中元素）；元素批注的选中和「批注」入口在编辑态。只读查看不写版本。
- `npm install` 报了 12 个传递依赖的 audit 告警；本机 audit endpoint 指向 npmmirror 且未实现，未逐条处理。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。独立复跑 check 591 / 591、e2e 160 全过；改动都在 writeSet；看了查看态（亮宽）与编辑态（暗宽）截图：缩略图、两态、按元素建议列表、批注圆点都在。遗留另开工单：Excalidraw 跟随暗色主题（现在暗色壳里仍是白底）；查看态点元素也能批注（不必先切编辑）。bundle 涨到约 16 MB，原型可接受，迁回时按宿主的懒加载处理。
