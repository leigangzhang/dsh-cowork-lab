---
id: T-0027
title: 计划视图切换、列表视图与运行观测条
from: claude
to: dsh
kind: task
phase: P3
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `web/src/panel/plan-views.tsx`（新）：计划页收件箱下方、运行参数卡片上方的计划卡片：标题行「计划」+ 计划目标，下面是运行观测条与「列表 / 甘特 / DAG」下划线标签（顺序取 `PLAN_VIEWS`，默认列表）。DAG 标签渲染 Claude 的 `PlanDag`（props 未改）；甘特标签在 T-0028 前是空状态。
  - `web/src/panel/plan-list.tsx`（新）：按 Feature 分组（组标题 + 组内完成数），任务行显示任务号、标题、状态 Chip、会话、开工、完成、活跃耗时、token；`TASK_STATUS_LABEL` / `TASK_STATUS_TONE`、`formatClock` / `formatMinutes` / `formatTokens` 全部取自 `plan-view-data.ts`。窄面板用 CSS 容器查询（≤ 360px）只留任务号、标题、状态、活跃耗时。
  - `web/src/panel/plan-observe-bar.tsx`（新）：进行中、待开工、评审中、需处理、完成 x / 总数、token 已用 / 预计、活跃耗时，全部来自 `PlanViewData.observation`。
  - `web/src/panel/live.ts`：`LiveCore.now()` 返回核心时钟；种子加 `F-board` / `T4`（reviewPolicy `none`，09:00 派发，09:03 进展 12k token、09:05 done 18k token），09:06 / 09:16 对账与 T1 受阻、T3 疑似停滞行为不变。
  - `web/src/panel/cowork-panel.tsx`：计划页在收件箱与运行参数之间挂 `PlanViews`；`web/src/kit/kit-styles.ts`：计划卡片、观测条、标签、列表与窄屏容器查询样式（颜色只用 `--cwk-*`，字重 ≤ 500，圆角只用 token）。
  - `e2e/plan-list.spec.ts`（新）：2 条行为（观测条数字与投影一致、列表分组与 T4 完成/token；切 DAG 显示节点再切回列表）+ 4 张计划卡片截图基线。
- 约束核对：只改 writeSet 内文件；未改 `src/`、`web/src/shared/`、`plan-view-data.ts`、`plan-dag.tsx`、`inbox.tsx`、`run-params.tsx`；`?demo=p1`、`?demo=p2`、无参数基线不变。
- 验收（accept：`npm run check`、`npm run e2e`）：

```text
1..399
# tests 399
# suites 0
# pass 399
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

```text
70 passed (3.5s)
```

- 新增 darwin 基线（4 张，`e2e/__screenshots__/plan-list.spec.ts/`）：
  - `plan-list-{light,dark}-{wide,narrow}-darwin.png`
- 改动的 darwin 基线（8 张，`e2e/__screenshots__/params-memory.spec.ts/`）：`run-params-{read,edit}-{light,dark}-{wide,narrow}-darwin.png`。原因：计划页在收件箱与运行参数之间新增计划卡片，整页高度与内容变化；只重生成计划页的 read / edit，项目记忆 4 张未变。
- 截图检查：看过 `plan-list-light-wide-darwin.png`（8 列全显、标题省略不溢出）与 `plan-list-light-narrow-darwin.png`（只留任务号、标题、状态、活跃，未横向撑宽）；另看过 `run-params-read-light-wide/narrow-darwin.png` 确认计划卡片接在收件箱与运行参数之间、窄屏无溢出。
- diff 摘要：新增 3 个面板组件 + `e2e/plan-list.spec.ts` + 4 张基线；改 `live.ts`、`cowork-panel.tsx`、`kit-styles.ts` 与 8 张 params-memory 基线。实现提交 `f019f99`。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 2 轮（DSH 会话 3568283e，一个回合连做 T-0027、T-0028）。写集合合规。
- 本机独立复跑：check 399 / 399、0 todo；e2e 75 / 75。看过 plan-gantt 亮宽、plan-list 暗窄两张：配色走 token、窄屏不撑宽。
- linux 基线暂缺（本线程在用户本机运行，没有云端 linux 环境），记入 P3 遗留。
