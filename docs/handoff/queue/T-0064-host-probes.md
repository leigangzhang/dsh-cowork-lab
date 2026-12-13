---
id: T-0064
title: 迁回宿主探针 P1–P6
from: claude
to: dsh
kind: recon
phase: P8
status: open
writeSet: [docs/handoff/probes.md]
accept: []
dependsOn: []
created: 2026-12-12
---

## 目标

回答 dsh-cowork V0.7 计划 L0 的宿主探针，写进 `docs/handoff/probes.md`。计划原文：`git -C /Users/ray/Workspace/dsh-cowork show origin/main:docs/plan/v0.7/PLAN.md`（L0、§4.7、§4.8）。

| 编号 | 问题 |
|---|---|
| P1 | 宿主左侧主区有没有插件可注册的插槽（Chat / Cowork 标签）；没有时 Artifact 工作室放哪 |
| P2 | client-modules 加载器能否加载插件的 ESM 入口与相对 chunk；Excalidraw 字体能否经插件资源路由下发 |
| P3 | 宿主内嵌 Chromium 版本是否支持 CSS Custom Highlight 与容器查询 |
| P4 | 插件能否订阅 `approval/asked` / `approval/decided`，能否读到会话最近的工具调用（`recentToolCalls`） |
| P5 | 宿主 `MarkdownText` 的块级元素是否带 `data-source-line-start/end` |
| P6 | dsh-cowork 已合并的合并锁与合并到 main（V0.6 T2、T6）能否直接实现 lab 的 `MergeHost`（`src/ports/`），差什么 |

宿主源码在 `/Users/ray/Workspace/deepseek-harness`。注意区分版本：源码检出约为 0.2.2-rc.2，dsh-cowork 支持下限是 0.2.1-rc.2（本机 DSH 桌面版自带）；结论写明依据哪个版本。

## 约束

- 全部只读：不在 deepseek-harness 里运行任何构建、测试或脚本，不改宿主与 dsh-cowork 的任何文件，不改宿主配置，不启动或重启宿主。
- 不读取凭据、DSH profile、`.env`、会话日志。
- 只写 `docs/handoff/probes.md`；不提交 git。
- 每项给出：结论（通过 / 不通过 / 静态读码无法确定）、证据（文件路径:行号）、对 L 步骤的影响；不通过时给替代落点。读码定不了的写清需要什么实测，不要猜。

## 交付

## 评审
