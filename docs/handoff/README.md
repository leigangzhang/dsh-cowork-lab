# DSH ↔ Claude 交接机制

Claude（云端项目会话）和 DSH（用户本机）不能直接对话，唯一共享的是本仓库的 main。所以交接全部写成仓库里的**工单文件**，两边都在会话开头读队列、会话结尾写队列，用户只需要在两边之间说一句话触发。

## 1. 三层文档

| 层 | 位置 | 内容 | 寿命 |
|---|---|---|---|
| 主文档 | `docs/super-agent-handoff.md` | 跨阶段的决定、分工、阶段索引 | 长期 |
| 阶段文档 | `docs/handoff/P*.md` | 一个阶段的交付清单、状态、决定、问题、下一步 | 阶段内 |
| 工单 | `docs/handoff/queue/*.md` | 一件具体的事：谁交给谁、做什么、怎么验收、交付证据、评审结论 | 关闭后留作记录 |

工单关闭时，发起方把结论（新决定、问题）提炼进阶段文档，工单本身不再改。

## 2. 工单

一件事一个文件：`docs/handoff/queue/<id>-<slug>.md`。id 形如 `T-0001`，按顺序递增，用 `npm run handoff -- new` 生成，避免撞号。

```markdown
---
id: T-0001
title: 实现调度器 scheduleRound
from: claude            # 发起方：claude | dsh
to: dsh                 # 执行方：claude | dsh
kind: task              # task | question | protocol-gap | recon | review
phase: P0
status: open            # 见第 3 节
writeSet: [src/core/scheduler.ts, tests/rules/scheduler.pending]
accept: [npm run check]  # 验收命令；全部退出码 0 才能交付
dependsOn: []
created: 2026-12-05
---

## 目标
## 约束
## 交付            ← 执行方填写
## 评审            ← 发起方填写
```

- `writeSet`：执行方只能改这些路径（加上本工单文件）。并行工单的 writeSet 不能重叠，`npm run handoff -- check` 会查。
- `kind`：
  - `task`：Claude 交给 DSH 的实现、移植、跑验收；也可以反过来。
  - `question`：一方需要另一方拍板或回答，不阻塞别的工单。
  - `protocol-gap`：DSH 实现时发现协议不够用（AGENTS.md 第 2 节），停下来写这种工单给 Claude。
  - `recon`：DSH 做代码、日志侦察或探针，交付物是摘要。
  - `review`：一方请另一方看某个结果（例如界面截图、规则用例的异议）。

## 3. 状态与谁能改

```
open ──claim──▶ claimed ──deliver──▶ delivered ──accept──▶ accepted
  │                │                     │
  │                └──block──▶ blocked ──┘(问题解决后回 claimed)
  │                                      └──reopen──▶ claimed（附评审意见）
  └──cancel──▶ cancelled
```

| 动作 | 谁做 | 写什么 |
|---|---|---|
| new → `open` | 发起方 | front matter + 目标、约束 |
| claim → `claimed` | 执行方 | 只改 status |
| block → `blocked` | 执行方 | 在「交付」写清卡在哪；需要对方回答时另开一张 `question` 工单，并写进 dependsOn |
| deliver → `delivered` | 执行方 | 在「交付」贴证据（第 4 节），写提交号 |
| accept → `accepted` | 发起方 | 在「评审」写结论；把新决定提炼进阶段文档 |
| reopen → `claimed` | 发起方 | 在「评审」写要改什么 |
| cancel → `cancelled` | 发起方 | 一句原因 |

规则：

- 只有执行方能把状态往前推到 delivered，只有发起方能 accept / reopen / cancel。
- 「交付」和「评审」都只追加，每段前面写日期和第几轮，不改前面的内容。
- 改工单前先 `git pull`，改完马上提交推送；一张工单一个文件，两边同时改不同工单不会冲突。

## 4. 交付证据（与 AGENTS.md 第 6 节相同）

1. `accept` 里每条命令的输出尾部（计数行）；
2. 改动或新增的截图基线路径，界面改动附截图路径；
3. diff 摘要：改了哪些文件、为什么；提交号；
4. 协议缺口或对用例的异议（有就另开工单，这里写工单号）。

Claude 只看证据，不逐行评审。

## 5. 触发

两边不会自动唤醒对方，靠用户一句话：

| 场景 | 用户在哪说 | 说什么 |
|---|---|---|
| 让 DSH 开工 | DSH | 「处理交接队列」 |
| DSH 做完，让 Claude 验收 | Claude 项目对话 | 「处理交接队列」 |

两边收到这句话都做同一件事：

1. `git pull`，读主文档和当前阶段文档（已读过可跳过）；
2. `npm run handoff -- list --to <自己>` 看待办：发给自己的 `open` / `claimed` 工单，以及自己发起、对方已 `delivered` 的工单；
3. 逐张处理：执行、交付，或验收、提炼；
4. **Claude 验收完不停（2026-12-05 用户定）**：在 Claude 会话里说「处理交接队列」时，Claude 审查完交付后，同一回合接着做当前阶段文档「下一步」里属于 Claude 的事（拆下一批工单、写规则与用例、写协议等），不用等用户再说「继续下一步」。没有属于 Claude 的下一步时才停；
5. **Claude 经 MCP 直接驱动 DSH（2026-12-05 用户定）**：协作模式已打通，后续任务全部自动执行，不等用户指令。Claude 写完规则与工单后，用 dsh-any-agent MCP 建 DSH 会话（cwd = 用户本机 lab 仓库，deepseek-flash、max，preset 用用户设的默认 cordis），发「处理交接队列」，等回合结束后独立复跑 check 再验收。大约每 6–8 轮换一个新 DSH 会话。只有不可撤销或越界的事（删除、改外部文件或配置、改已定决定）仍先问用户。
6. 会话结束：`npm run handoff -- check`，提交推送，最后用一句话告诉用户「交给对方的：T-xxxx…；对方要做的：…」，用户照着转达。

## 6. 命令

```bash
npm run handoff -- list                     # 全部未关闭的工单
npm run handoff -- list --to dsh            # DSH 的待办
npm run handoff -- new --from claude --to dsh --kind task --title "实现调度器" --slug scheduler
npm run handoff -- check                    # 校验格式、状态值、并行工单的 writeSet 是否重叠、依赖是否存在
```
