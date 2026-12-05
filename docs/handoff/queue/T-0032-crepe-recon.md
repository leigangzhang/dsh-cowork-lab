---
id: T-0032
title: Milkdown Crepe 试做与对比
from: claude
to: dsh
kind: recon
phase: P4
status: accepted
writeSet: [docs/handoff/probes/crepe-recon.md, docs/handoff/probes/crepe/]
accept: []
dependsOn: [T-0031]
created: 2026-12-05
---

## 目标

主文档定了「编辑态块内就地编辑（现有 CodeMirror）；同时试做 Milkdown Crepe 再定」。这一单只做试做和对比，结论写进 `docs/handoff/probes/crepe-recon.md`，**不往本仓库加依赖、不改代码**。

1. 在仓库外的临时目录（如 `/tmp/crepe-trial`）用 npm 装 `@milkdown/crepe` 当前稳定版，写一个最小页面加载与 T-0031 演示页相同的 Markdown，esbuild 打包。
2. 记录：
   - 版本、包体积（打包后 JS / CSS 的 min + gzip）、传递依赖数量，与 CodeMirror 方案（T-0031 打包增量）对比。
   - Markdown 往返保真：同一份示例 load → 不改动 → 导出，与原文逐行 diff；再做「加粗一句、改一个列表项、改表格一格」后导出，看是否改动了无关行（空行、列表标记、表格对齐、代码块围栏、转义）。
   - 能否只编辑一个块（块内就地）还是只能整篇所见即所得；能否拿到源码行号（与批注锚点、`data-source-line-*` 对齐的可能性）。
   - 主题定制：能否只用 CSS 变量接 `--cwk-*`，是否需要覆盖大量内置样式；字重、圆角能否按我们的约束收住。
   - 工具条能否限制为 Markdown 能表达的格式。
   - 与 React 18.3.1、esbuild 0.28.2 的兼容问题。
3. 结论：推荐 CodeMirror 块内编辑 / Crepe / 两者并存（说明场景），列出理由与风险。可附 2–4 张截图到 `docs/handoff/probes/crepe/`。

## 约束

- 不在本仓库 `package.json` 加任何依赖；临时目录用完可留在 /tmp。
- 只 `git add` 写集合路径和工单文件。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 报告：`docs/handoff/probes/crepe-recon.md`（版本/体积/依赖、Markdown 往返保真、块内编辑与源码行号、主题、工具条、React/esbuild 兼容性、结论与风险）。
- 试做环境：`/tmp/crepe-trial`（仓库外，未进 git），`@milkdown/crepe@7.23.1`、`esbuild@0.28.2`、React 18.3.1；加载与 T-0031 演示页相同的 24 行 Markdown，另有 light / dark / escape 三个页面。
- 关键数据：
  - JS 2,793,564 B min / 929,702 B gzip；CSS 78,926 B / 11,891 B gzip；KaTeX 字体 1,076,572 B；lockfile 243 个包（4 个直接依赖之外 239 个传递）。
  - T-0031 CodeMirror 方案的 app 增量：+544,606 B min / +185,614 B gzip；Crepe 约为其 5 倍。
  - 关闭 `TopBar / AI / Latex / ImageBlock` 后体积只差 102 B，feature 开关不 tree-shake；主入口静态带 Vue 3.5.47、KaTeX、CodeMirror language-data。
  - 未编辑导出已改写列表标记（`-` → `*`）、表格对齐（`---` → `--`）并丢掉文末空行；转义收尾反斜杠丢失（`\<tag\>` → `\<tag>`）。DOM 中 0 个 `data-source-line-start`，整篇 ProseMirror contenteditable。
- 截图：`docs/handoff/probes/crepe/crepe-{light,dark,narrow}.png`；同目录还有 `roundtrip*.md`、`roundtrip.diff`、`edited.diff`、`escape*.md`、`escape.diff`。
- 结论：建议 P4 继续用 CodeMirror 块内编辑；Crepe 只作为以后「整篇所见即所得」模式候选，需先接受保存会规范化 Markdown、补 source position 映射、做大量主题覆盖并承担 ~0.93 MB gzip 预算。
- 约束核对：未改仓库 `package.json` / 锁文件 / `src` / `web` 代码；未在仓库加依赖。只新增本单 writeSet 路径。试做目录留在 `/tmp/crepe-trial`。
- 本单 `accept` 为空（只出报告），没有新增 check / e2e 基线；交付提交 `4713fac`。

## 评审

### 2026-12-05 Claude

通过。报告完整（体积、往返 diff、转义、行号、主题、工具条、兼容性），证据文件齐。采纳结论：P4 块内编辑用 CodeMirror；Crepe 留作以后「整篇所见即所得」模式的候选，前提写在报告第 7 节。
