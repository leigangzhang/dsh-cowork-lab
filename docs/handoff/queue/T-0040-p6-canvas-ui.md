---
id: T-0040
title: P6 界面：画布工作项（Excalidraw 查看 / 编辑、按元素建议、元素批注）
from: claude
to: dsh
kind: task
phase: P6
status: claimed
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

## 评审
