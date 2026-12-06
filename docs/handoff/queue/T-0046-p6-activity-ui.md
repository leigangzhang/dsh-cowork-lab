---
id: T-0046
title: P6 界面：右侧「活动」标签活动流
from: claude
to: claude
kind: task
phase: P6
status: open
writeSet: [web/src/panel/activity-stream.tsx, web/src/panel/activity-stream-styles.ts, web/src/panel/cowork-panel.tsx, web/src/panel/live.ts, web/src/host/host-sim.ts, web/src/styles.ts, e2e/activity.spec.ts, e2e/__screenshots__/activity.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0044, T-0045]
created: 2026-12-06
---

## 目标

照 `docs/design/p6/studio-and-activity.png` 右半边做 Cowork 面板「活动」标签（现在是空占位）。

1. 头部：「活动流」+ 绿点「实时」；右侧链接「Artifact 工作室」→ 左侧主区切到 Cowork（宿主模拟里加一个切换入口）。
2. 类别 Chip：全部 / 计划 / 主题 / 合并 / 资料 / 规则（对应 ActivityCategory plan / topic / merge / asset / rule）。
3. 按天分组（今天 / 昨天 / `M 月 D 日`），组头右侧 `N 条`。每条：类别色圆点、`HH:MM`、label、text（主行）、detail（次行）；有 target 时 detail 末尾加链接（inbox「收件箱」、plan「计划」、work-item「查看」开右侧标签、asset「工作室」）。
4. 默认显示最近 7 条，下面虚线框「更早 N 条 ›」点开全部。
5. 底部说明「活动流只追加、只读；收件箱只取其中需要你处理的项。」
6. 数据：live.ts 用 `activityEntries(全部事件, 投影)`，新事件到来时刷新。
7. e2e `activity.spec.ts`：种子场景里五类都有、筛选、展开更早、点链接跳转；截图 默认 / 筛选 / 展开 × 亮暗 × 宽窄。

## 约束

- 同 T-0044。

## 交付

## 评审
