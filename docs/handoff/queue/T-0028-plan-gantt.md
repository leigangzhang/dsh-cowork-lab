---
id: T-0028
title: 甘特视图
from: claude
to: dsh
kind: task
phase: P3
status: open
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

## 评审
