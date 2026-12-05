---
id: T-0028
title: 甘特视图
from: claude
to: dsh
kind: task
phase: P3
status: accepted
writeSet: [web/src/panel/plan-gantt.tsx, web/src/panel/plan-views.tsx, web/src/kit/kit-styles.ts, e2e/plan-gantt.spec.ts, e2e/__screenshots__/plan-gantt.spec.ts/]
accept: [npm run check, npm run e2e]
dependsOn: [T-0027]
created: 2026-12-05
---

## 目标

计划页「甘特」标签（`plan-gantt.tsx`），数据来自核心 `ganttLayout({ now, features, tasks, assignments })`（取 `PlanViewData`）。

- 左侧任务列（按 Feature 分组，与列表一致：任务号 + 标题），右侧时间轴，从 `layout.from` 到 `layout.to`，刻度按跨度自动取 15 分钟 / 30 分钟 / 1 小时 / 2 小时，刻度文字用 `formatClock`。
- 条的样式按 `bar.kind`：done 实心、active 实心 + 从 bar.end 到 expectedEnd 的虚线余量、estimated 只描边、cancelled 浅色带删除线标签；bar 为 null 的行只留标题。颜色只用 token（建议 done → ok、active → accent、estimated → muted 线、cancelled → muted）。
- 一条竖线标出「现在」（`PlanViewData.now`）。
- 鼠标悬停条显示一行提示（任务号、状态、开始–结束、活跃耗时）；用共享 Tooltip。
- 窄屏：任务列收窄到任务号，时间轴横向滚动，不撑宽面板。
- `plan-views.tsx` 的甘特标签换成这个组件。
- e2e `e2e/plan-gantt.spec.ts`：行为（T4 是 done 条、T3/T1 是 active 条、T2 是 estimated 条且在 T1 预计结束之后；现在线存在）+ 截图基线 亮 / 暗 × 宽 / 窄（darwin）。

## 约束

- 同 T-0027：只拼共享控件，颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 token，不引入新库（甘特不用图表库，div + CSS 画）。
- 不改 `src/`、`web/src/shared/`、`plan-view-data.ts`、`plan-dag.tsx`、`plan-list.tsx`。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `web/src/panel/plan-gantt.tsx`（新）：数据取核心 `ganttLayout({ now, features, tasks, assignments })`；左侧任务列按 Feature 分组（任务号 + 标题），右侧时间轴从 `layout.from` 到 `layout.to`，刻度按跨度取 15 / 30 / 60 / 120 分钟，文字用 `formatClock`。
  - 条按 `bar.kind`：done 实心（`--cwk-success`）、active 实心（`--cwk-accent`）并从 `bar.end` 到 `expectedEnd` 画虚线余量、estimated 只描边（`--cwk-soft`）、cancelled 浅色并带删除线「已取消」标签；bar 为 null 的行只留标题。一条竖线标出 `PlanViewData.now`。
  - 悬停条用共享 `Tooltip`，提示为「任务号 · 状态 · 开始–结束 · 活跃耗时」。
  - 窄面板：任务列收窄到任务号、分组标题隐藏，时间轴 `overflow-x: auto` 横向滚动、标签列 sticky，不撑宽面板。
  - `web/src/panel/plan-views.tsx`：甘特标签从占位换成 `PlanGantt`；`web/src/kit/kit-styles.ts`：甘特与窄屏容器查询样式（颜色只用 `--cwk-*`，字重 ≤ 500，圆角只用 token）。
  - `e2e/plan-gantt.spec.ts`（新）：T4 为 done、T1/T3 为 active、T2 为 estimated 且开始不早于 T1 的 `expectedEnd`，现在线存在；4 张计划卡片截图基线。
- 约束核对：只改 writeSet 内文件；未改 `src/`、`web/src/shared/`、`plan-view-data.ts`、`plan-dag.tsx`、`plan-list.tsx`；未引入新库（div + CSS 画条）。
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
75 passed (3.6s)
```

- 新增 darwin 基线（4 张，`e2e/__screenshots__/plan-gantt.spec.ts/`）：
  - `plan-gantt-{light,dark}-{wide,narrow}-darwin.png`
- 改动的既有基线：无（列表视图与 params-memory 基线在 T-0028 未变）。
- 截图检查：看过 `plan-gantt-light-wide-darwin.png`（Feature 分组、17:00–18:00 每 15 分钟刻度、active 实心 + 虚线余量、T4 done 条、T2 描边估位条、现在线）与 `plan-gantt-light-narrow-darwin.png`（任务列只剩 T1–T4、时间轴在卡片内横向滚动、面板未被撑宽）；另看过暗色窄版确认 token 配色。
- diff 摘要：新增 `plan-gantt.tsx` + `e2e/plan-gantt.spec.ts` + 4 张基线；改 `plan-views.tsx`（换组件）与 `kit-styles.ts`（+61 行甘特样式）。实现提交 `d20145b`。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 2 轮（DSH 会话 3568283e，一个回合连做 T-0027、T-0028）。写集合合规。
- 本机独立复跑：check 399 / 399、0 todo；e2e 75 / 75。看过 plan-gantt 亮宽、plan-list 暗窄两张：配色走 token、窄屏不撑宽。
- linux 基线暂缺（本线程在用户本机运行，没有云端 linux 环境），记入 P3 遗留。
