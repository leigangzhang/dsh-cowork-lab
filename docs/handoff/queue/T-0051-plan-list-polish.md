---
id: T-0051
title: 列表视图：筛选、列与行展开
from: claude
to: dsh
kind: task
phase: P7
status: claimed
writeSet: [web/src/panel/plan-list.tsx, web/src/panel/plan-list-styles.ts, e2e/plan-list.spec.ts, e2e/__screenshots__/plan-list.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

按设计稿「计划 · 列表视图」补齐 T-0027 的列表（数据全部来自现有 PlanViewData / Projection，不改协议）：

1. 顶部一行：状态筛选 chip「全部 N / 运行中 N / 待你审核 N / 异常 N / 排队 N / 已完成 N」（异常 = 受阻、疑似停滞、无响应一类；按 TASK_STATUS 归类，写进文件头注释），选中一个只显示该类行，组头计数跟着变。
2. 列改为：任务（任务号 + 标题）/ 状态 / 依赖（前驱任务号，没有写「—」）/ 用时 / 预计（活跃耗时 / 契约估计分钟）/ 更新（最近进展的相对时间，用 `lastProgressAt`，没有写「—」）/ 行尾入口：有待处理收件箱项的写「收件箱」，有会话的写「会话」（会话入口沿用现有 openWorkItem 或宿主模拟里已有的打开会话函数，没有就只显示文字并在交付里说明）。原来的 开工 / 完成 / token 三列收进行展开。用时超出预计时用时变琥珀（`var(--cwk-warn)`）。
3. 组头：`▾ <Feature 标题> · <完成 x/y>`，可点折叠。
4. 点行展开详情（同 DAG 详情条的字段：会话、开工、完成、活跃耗时、token 已用 / 预计、派发次数），再点收起；同时只展开一行。
5. 表头可点排序（任务号、状态、用时），再点反向；默认按 Feature 分组内的计划顺序。
6. 文件头注释里「列表是默认视图」改掉（DAG 才是默认）。
7. 设计稿里的「上下文」列、组头的主题名与「续 N」、「只看关键路径」要协议或核心数据，先不做。
8. 窄屏沿用容器查询：只留任务、状态、用时 / 预计。
9. e2e：筛选、展开、排序；截图默认 / 筛选 / 展开 × 亮暗 × 宽窄。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

## 评审
