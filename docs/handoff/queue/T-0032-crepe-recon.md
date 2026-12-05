---
id: T-0032
title: Milkdown Crepe 试做与对比
from: claude
to: dsh
kind: recon
phase: P4
status: open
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

## 评审
