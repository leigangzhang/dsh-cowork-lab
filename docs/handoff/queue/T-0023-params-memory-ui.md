---
id: T-0023
title: 运行参数与项目记忆界面
from: claude
to: dsh
kind: task
phase: P2
status: open
writeSet: [web/src/panel/run-params.tsx, web/src/panel/project-memory.tsx, web/src/panel/cowork-panel.tsx, web/src/panel/live.ts, web/src/kit/kit-styles.ts, e2e/params-memory.spec.ts, e2e/__screenshots__/params-memory.spec.ts/]
accept: [npm run check, npm run e2e]
dependsOn: [T-0020, T-0022]
created: 2026-12-05
---

## 目标

主文档「已定的界面决定」：运行参数 = 项目默认 / 本计划覆盖（并发、时段、各角色模型、自治、预算、看门狗时限、轮换线）；规则、决策、约定进项目记忆。两块都是简单界面，交 DSH。数据都来自 T-0020 的 `?demo=live` 本地投影。

1. **运行参数**（`web/src/panel/run-params.tsx`）：计划页收件箱下方一张卡片「运行参数」，标题行带计划名。逐行显示 `effectiveRunParams(DEFAULT_RUN_PARAMS, plan)` 的值，被本计划覆盖的行带「本计划」标记，其余带「项目默认」。卡片右上「编辑」切到表单：并发、自治（三选一）、看门狗 tick、三个看门狗时限、轮换软线 / 强制线；「保存」→ 模拟 `POST /plans/:planId/run-params` → `setRunParams`；返回 issues 时在对应字段下显示一行错误，不关表单；成功后回到只读，值来自事件折叠后的投影。「取消」放弃修改。
2. **项目记忆**（`web/src/panel/project-memory.tsx`）：「项目记忆」标签页按计划分组列出 policies（原文、创建时间；enforcedBy 非空带「配置强制」标记，否则「提示词」）。没有 policy 时保持现有空状态文字。
3. `?demo=live` 的种子场景补一条 policy（`plan.policy_changed`，例如「不要改 docs/protocol.md」）和一个计划覆盖（例如并发 2）。
4. `e2e/params-memory.spec.ts`：行为（覆盖行带「本计划」；把并发改成 0 保存后显示错误；改成 2 保存后回到只读并显示 2；项目记忆列出那条 policy）+ 截图基线：运行参数只读 / 编辑、项目记忆 × 亮 / 暗 × 宽 / 窄，本机生成 darwin 基线；linux 基线由 Claude 在云端生成。

## 约束

- 只拼共享控件（Button、Chip、Input、Card、EmptyState 等）和本仓库的组件；颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 token。
- 不改 `src/`、`web/src/shared/`、`web/src/panel/inbox.tsx`；`?demo=p1`、`?demo=p2` 和无参数时的现有基线不变。
- 交付时列出新增的 darwin 基线，并看一张编辑态截图确认表单不撑宽面板。

## 交付

## 评审
