---
id: T-0027
title: 计划视图切换、列表视图与运行观测条
from: claude
to: dsh
kind: task
phase: P3
status: open
writeSet: [web/src/panel/plan-views.tsx, web/src/panel/plan-list.tsx, web/src/panel/plan-observe-bar.tsx, web/src/panel/cowork-panel.tsx, web/src/panel/live.ts, web/src/kit/kit-styles.ts, e2e/plan-list.spec.ts, e2e/__screenshots__/plan-list.spec.ts/, e2e/__screenshots__/params-memory.spec.ts/, e2e/live.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0025, T-0026]
created: 2026-12-05
---

## 目标

主文档「已定的界面决定」：计划标签有 DAG / 列表 / 甘特三种视图；运行观测看整个计划。列表是简单界面，交 DSH。数据和词汇统一用 Claude 写的 `web/src/panel/plan-view-data.ts`（`planViewData`、状态标签与色调、时间 / token 格式化），不要在视图里另写一份。

1. **live 种子**（`live.ts`）：
   - `LiveCore` 加 `now(): IsoTime`（核心时钟，视图的「现在」，保证截图稳定）。
   - 种子再加一个 Feature 和一个已完成的任务（例如 `F-board`「计划视图」/ `T4`「列表视图」，`reviewPolicy: 'none'`，规模 S）：第一轮一起派发，模拟会话累计 token 增长（直接改内存会话的 totalTokens），几分钟后上报 done，让投影里有开工、完成时间和 token 用量。T1 受阻、T3 疑似停滞两条收件箱条目和现有 live 行为不变。
2. **视图切换**（`plan-views.tsx`）：计划页收件箱下方、运行参数卡片上方一个区块：标题行「计划」+ 计划目标，下面是运行观测条，再下面是下划线标签「列表 / 甘特 / DAG」（顺序取 `PLAN_VIEWS`，默认列表；DAG 做好后 Claude 改默认）。DAG 标签渲染 `PlanDag`（`plan-dag.tsx`，Claude 写，现在是占位，props 不改）；甘特标签在 T-0028 之前先放一行空状态。
3. **运行观测条**（`plan-observe-bar.tsx`）：一行数字（窄屏换行）：进行中、待开工、评审中、需处理、完成 x / 总数；token 已用 / 预计；活跃耗时。全部来自 `PlanViewData.observation`。
4. **列表视图**（`plan-list.tsx`）：按 Feature 分组（组标题 + 组内完成数），每个任务一行：任务号、标题、状态 Chip（`TASK_STATUS_LABEL` / `TASK_STATUS_TONE`）、会话、开工、完成、活跃耗时、token。时间用 `formatClock(…, 运行参数 utcOffsetMinutes)`。窄屏只留任务号、标题、状态、耗时。
5. **e2e**：新增 `e2e/plan-list.spec.ts`：行为（观测条数字与投影一致；列表按 Feature 分组、T4 显示完成和 token；切到 DAG 显示占位、切回列表）+ 截图基线：观测条 + 列表 × 亮 / 暗 × 宽 / 窄（darwin）。计划页布局变了，`params-memory.spec.ts` 里计划页的基线如有变化，`npm run e2e:update` 后在交付里列出来；`e2e/live.spec.ts` 里依赖种子任务数的断言按新种子改。

## 约束

- 只拼共享控件和本仓库组件；颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 token；不引入新库。
- 不改 `src/`、`web/src/shared/`、`plan-view-data.ts`、`plan-dag.tsx`、`inbox.tsx`、`run-params.tsx`；`?demo=p1`、`?demo=p2`、无参数的基线不变。
- 协议或 `plan-view-data.ts` 不够用时停下来写 protocol-gap 工单。

## 交付

## 评审
