---
id: T-0064
title: 迁回宿主探针 P1–P6
from: claude
to: dsh
kind: recon
phase: P8
status: accepted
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

### 2026-12-12 · 第 1 轮（DSH）

目标已按只读方式完成，结论与证据写在 `docs/handoff/probes.md`。没有提交 git。

结论摘要：

| 编号 | 结论 |
|---|---|
| P1 | 不通过（没有全局主区的 Chat / Cowork 标签槽）；替代落点是全局主面板 `main` + `sidebar.panellist`，会话级 `conversation.view` 有代价 |
| P2 | 不通过（ESM 入口与 ESM chunk 都不被接受）；相对 chunk 只在 CJS closure factory 协议下可行；字体不经 package asset 路由，且全量 13 MB 字体与 6 MiB packed 预算冲突 |
| P3 | 通过（宿主内嵌 Chromium 152；容器查询宿主已在用，CSS Custom Highlight 在 Chrome 105+） |
| P4 | 通过（approval 事件可订阅；`recentToolCalls` 无现成 API，数据源可用，需自建 fold；bash 的 `writtenPaths` 有缺口） |
| P5 | 不通过（宿主 `MarkdownText` 无 `data-source-line-start/end`）；批注层需插件自带 Markdown 渲染器 |
| P6 | 不通过（不能直接把 `cowork_checkout_merge` 当 `MergeHost`）；T2 锁与 T6 合并语义可复用，差 8 项，需新增平台适配层 |

证据：

- 方式：只读静态读码；没有在 `deepseek-harness` 里构建、测试、运行脚本，没有启动/重启宿主，没有改宿主或 dsh-cowork 的文件，没有改宿主配置，没有读取凭据、profile、`.env` 或会话日志。
- 版本：宿主源码 `ddac96760b`（`dsh-v0.2.2-rc.2`）；本机 `DSH Desktop 2.app` 2.0.18 内置 `@deepseek-ai/dsh` 0.2.1-rc.2；插件 `dsh-cowork` @ `origin/main` `6395959`（含 T2 `ae91d64`、T6 `ea8b0fa`）；lab 当前 worktree `826fdc8`。
- 产物：`docs/handoff/probes.md`（P1–P6 逐项结论、`文件:行号` 证据、对 L7/L10/L11/L12 的影响、替代落点、未核实清单）。
- 工单 `accept` 为空，本次只改文档，没有代码或界面改动。`npm run check` / `npm run e2e` 未运行：worktree 没有 `node_modules`，且这两条检查不覆盖文档结论。
- `node scripts/handoff.mjs check`：`✓ 64 张工单，格式与写集合检查通过`（exit 0）。
- 没有提交 git（用户明确要求）。

未核实与遗留：

- P1/P2/P3/P4/P5 都没有在运行中的宿主里做运行时探针；P2 没有用人造插件验证 chunk 协议与字体路由，P4 没有构造真实审批事件，P5 没有 DOM 探针。
- P6 没有做真实 git 合并的集成测试；差异清单是静态结论。
- 建议登记 KNOWN_ISSUES 的项列在 `docs/handoff/probes.md` 第 9 节；本工单 `writeSet` 只允许 `docs/handoff/probes.md`，没有改 `KNOWN_ISSUES.md`。
- 协议缺口/用例异议：没有新的协议缺口；P6 的 `MergeHost.merge` 结果类型可能需要在 L7 前扩展（`lab src/ports/` 由 Claude 维护），已作为决策点写在探针第 7 节差异 7。

## 评审

2026-12-12 Claude 验收通过：抽查 P1、P2、P3、P5 的证据属实；P1、P2、P5、P6 不通过，归入 X2 修订。
