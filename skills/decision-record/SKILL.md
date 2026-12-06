---
name: decision-record
description: 写或更新 Cowork 的决策记录（提案、落地、驳回、推翻）。用户要求记一条决定，或一项改动引入公开工具 / 存储格式、改了线程生命周期或交接格式、在两种架构间做了选择、改变了下一个代理能做什么时使用。
---

# 决策记录

Cowork 给每个工作流层面的决定留一条短记录，生命周期与骨架照搬 dsh-cowork 的 `.agents/notes/`。
记录经 `cowork_plan` 的 `decision_propose` / `decision_resolve` 写入（只有 master 能调）；正文是一份 markdown 工作项，
用户可以批注、提建议；左侧 Artifact 工作室的「决策记录」类别列出全部记录。

## 什么时候写

只在用户明确要一条记录，或一项较大的改动满足下面至少一条时写提案：

- 引入公开工具、存储格式或预设契约；
- 改变线程生命周期或交接格式；
- 在两种架构之间做了选择；
- 改变了下一个代理能做或不能做的事。

日常修复、措辞、单次提交、评审轮次、子任务都不写。一个工作流最多一条记录：相关的决定合并成一条，不拆成一串细碎记录。

## 类别（封闭集合）

`feature` 功能 / `bug-fix` 缺陷修复 / `simplification` 简化 / `architecture` 架构 / `process` 流程 / `testing` 测试。

## 流程

1. **提案**：从 [templates/proposed.md](templates/proposed.md) 起草，填满每个小节，调
   `cowork_plan { action: 'decision_propose', title, class, body, planId?, taskId?, supersedes? }`。
   记录落在 `.agents/notes/proposed/<class>/<date>-<id>.md`。
2. **落地**：交付这项工作的同一次，把正文按 [templates/implemented.md](templates/implemented.md) 重写成现在时，调
   `decision_resolve { decisionId, status: 'implemented', body }`；记录移到 `implemented/<class>/`。
3. **驳回**：按 [templates/rejected.md](templates/rejected.md) 写，`问题` 和 `方案`（连同输掉的验收标准与计划）冻结在提出时的样子，
   `驳回理由` 写证据、这次驳回排除了什么、将来的提案要赢需要什么改变。调 `decision_resolve { status: 'rejected' }`。
   驳回记录不再能防止一个诱人的错误时就删掉。
4. **落地是骨架重写，不是改名**：`方案` 变成 `决定`，`验收标准` 与 `风险` 并进 `后果`，验收编号（`[A1]`…）留在 `测试` 里。
   每个生命周期都要有 `问题` 和非空的 `考虑过的替代方案`。
5. **落地后不原地改决定**：要推翻就新写一条提案，`supersedes` 指向旧记录。事实（路径、符号、默认值）可以随代码修正。

## 骨架（插件会检查，不合就拒）

| 状态 | 必有小节 | 不能有 |
|---|---|---|
| proposed | 问题、方案、不变量影响、考虑过的替代方案、验收标准、风险（可选：交付阶段） | 决定、后果、测试、驳回理由 |
| implemented | 问题、决定、不变量影响、考虑过的替代方案、后果、测试 | 方案、验收标准、风险、交付阶段、驳回理由 |
| rejected | 问题、方案、考虑过的替代方案、驳回理由 | 决定、后果 |

只剩模板占位（`<…>`）的小节算空。拒绝时 `summary` 会列出缺的、多的、空的小节，按它改完再调一次。

## 写法

- `问题` 脱离方案也站得住：什么坏了、对谁、今天的代价；写事实，不写形容词。
- `决定` 用现在时，写清承载它的文件、键、默认值、事件、命令，让读者能逐句对照代码。
- 替代方案每个一段，加粗开头写名字，再写为什么输了；没真正考虑过的不要编。
- 每条验收标准都能翻成断言、命令或截图，带稳定编号，并写出会变红的检查。
