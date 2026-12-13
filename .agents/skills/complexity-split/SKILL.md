---
name: complexity-split
description: 批量拆分超过圈复杂度 / 认知复杂度阈值的函数：度量、按文件切成互不重叠的几份、派给多个 DSH 并行、独立验收、合并复验。凡是用户提到「复杂度」「fallow」「函数太长 / 太复杂要拆」「迁回前整改」「派 DSH 并行重构」，或需要对很多文件做行为不变的机械性重构时都用本技能。
---

# 复杂度拆分（多会话并行）

目标是纯重构：行为、文案、DOM、导出都不变，只让超阈值函数归零。安全网是规则测试、端到端和截图基线，所以这件事适合并行派发，判定靠自己复跑，不靠交付说明。

## 1. 度量

用 dsh-cowork 的二进制和配置（迁回后要过的就是它），只读引用，不改那个仓库。在要度量的仓库根目录运行：

```bash
/Users/ray/Workspace/dsh-cowork/node_modules/.bin/fallow health --no-cache --format json -c /Users/ray/Workspace/dsh-cowork/.fallowrc.jsonc
```

- 只数 `findings[]` 里 `path` 以 `src/`、`web/src/` 开头且 `cyclomatic > 20 || cognitive > 15` 的。
- 只超 CRAP 的不算：它随覆盖率走。没有覆盖率数据时拆得越细 CRAP 告警反而越多，总条数上升是正常的。
- 按文件汇总出「文件 → 超标函数数」，这是切分依据。
- 要把命令存进变量复用时注意 zsh 不会按空格拆词，直接写完整命令。

## 2. 切分

- 按**文件**切，不按函数：两个会话不能改同一个文件。
- 按功能域归组（例如核心层 / 计划与收件箱界面 / 文档与画布界面），每份 20–50 个函数。3 份合适：DSH 默认最多同时 4 个进程，留一个给别的任务。
- 每份一张工单（`docs/handoff/queue/`），`writeSet` 列到文件，`npm run handoff -- check` 会查重叠。
- 和会改同一批文件的任务（如全量改名）串行，不要并行。

工单约束照抄这几条，每条都是验收时要查的：

- 行为、文案、DOM 结构、testid、类名、样式不变。
- 不改导出的类型、函数名、签名；辅助函数默认不导出。
- 不改协议、端口、`web/src/shared/`、测试、e2e、截图基线。
- 不用抑制注释，不改 fallow 配置或阈值。
- 不提交 git（工作区沙箱写不了主仓库的 `.git`，由派发方提交）。
- 分批做，每批跑 `npm run check`。

## 3. 准备与派发

- 每份一个工作树，建在仓库的 `.claude/worktrees/` 下，这样能沿用主目录的 `node_modules`。分支从包含工单的提交拉出。
- 每个工作树先取基线，否则端到端没有图可比：`SHOTS_HUB=<主目录>/.baselines npm run shots -- pull`。
- `dsh_start(cwd=工作树, permission=workspace-write)` → `dsh_send` 给目标和工单路径。工单里原本约定由别人写的文件，要在 prompt 里说明这次用户指定它做。
- e2e 端口 4173 固定：写明被占用时等待重试，不结束别人的进程。
- 每个会话起一个后台进程等哨兵文件，不轮询。
- 中途改切分：先 `dsh_interrupt`，看工作区已经改了什么，再重写工单重派。

参考耗时：112 个函数分 3 份并行，每份约 15–17 分钟。

## 4. 逐份验收

在各自工作树里自己跑，全过才 `dsh_review` pass 并提交：

| 查什么 | 怎么查 |
|---|---|
| 超标归零 | 第 1 节命令，限本单写集合 |
| 没越界 | `git status --short` 对照写集合 |
| 没有抑制 | `git diff -U0` 里搜 `fallow-ignore`、`eslint-disable`、`@ts-ignore`、`@ts-expect`、` as any` |
| 导出没变 | 前后比较所有 `^export ` 行；挪到新文件的要有 re-export |
| 测试 | `npm run check` |
| 端到端与截图 | `CI=1 npm run e2e`（不带 `CI=1` 会复用别的工作树起的服务） |

没有端到端覆盖的数据脚本（演示种子、运行时拼装）要求改前改后对比输出。

## 5. 合并复验

单份通过不代表合起来通过。新开一个分支逐个 `git merge --no-ff`，然后整体再跑一遍：全仓度量、`npm run check`、`CI=1 npm run e2e`、`npm run visual:diff`（和合并前的数字逐页比，应当一致）。

之后工单改 `accepted` 并写复验结果，`dsh_release` 释放会话。推送和开 PR 按用户授权。

## 回报

给用户：超标函数前后数量、测试与端到端计数、像素对比有无变化、分支名与是否已推送。把新出现的超长文件、恰好压在阈值上的函数记成遗留，不顺手扩大范围。
