---
id: T-0049
title: 项目记忆按交互稿重排（现有数据）
from: claude
to: dsh
kind: task
phase: P7
status: claimed
writeSet: [web/src/panel/project-memory.tsx, web/src/panel/project-memory-styles.ts, e2e/params-memory.spec.ts, e2e/__screenshots__/params-memory.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

用户 2026-12-06 定：项目记忆以交互稿为准，设计稿截图 `docs/design/p7/project-memory.png`。用现有数据（`plans[].policies`、`decisions`、`runParamChanges`）把「项目记忆」标签改成这个布局：

1. 左侧分类导航（选中项浅蓝底）：规则 / 决策 / 约定与所有权 / 计划摘要 / 变更记录，右边是计数；导航下方一段说明：「这里存长期有效的信息。主会话、新建和轮换的会话都从这里读取，不靠聊天记录传话。」窄屏（面板 < 600）导航改成顶部一行下划线标签。
2. 右侧：点分类滚动到对应区块（或只显示该区块，二选一，写进交付说明）。
   - 规则：标题「规则」+ 小标签 `policies r<policiesRev>`（取最新计划的 policiesRev）。每条规则一张白色圆角卡：第一行规则原文，右侧标签「已强制」（`enforcedBy !== null`，绿）或「写在任务契约」（中性）；第二行灰字：`r<序号> · 来自计划 v<rev>`、时间、`强制方式：<enforcedBy>`（有才显示）。规则按项目汇总，不再按计划分组；同一 policyId 只出一张。
   - 决策：标题「决策」+ 灰字「· 影响多个主题的取舍，经评审合并」；每条一张卡：标题、灰字「状态 · 类别 · 日期」，链接「决策记录（工作项）」打开正文（沿用 onOpenDecision）。
   - 约定与所有权：暂无数据，显示一行空状态「还没有约定。」（计数 0）。
   - 计划摘要：虚线框，文字「计划结束时由插件写入：目标、实际耗时与 token、重规划次数、遗留问题。完整报告进 Artifact Studio。」（计数 0，数据等协议）。
   - 变更记录：现有 runParamChanges 列表，改成同样的卡片样式。
3. 设计稿里有、现在没数据的（规则的「来自你 · 主会话 19:04」、送达 2/2 个在跑会话、违反次数、原话、在主会话中查看、「新增规则」按钮、约定与所有权数据、计划摘要数据）先不做，Claude 记为协议待办，不用另开 protocol-gap。
4. e2e：`params-memory.spec.ts` 里项目记忆的用例按新结构改；截图项目记忆 × 亮暗 × 宽窄（含 `?runparams=1` 与 `?decisions=1` 已有的场景）。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

## 评审
