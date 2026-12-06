---
id: T-0046
title: P6 界面：右侧「活动」标签活动流
from: claude
to: claude
kind: task
phase: P6
status: accepted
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

### 2026-12-06（Claude，云端）

Claude（云端）自写自验。

- 新 `web/src/panel/activity-stream.tsx`、`activity-stream-styles.ts`；`live.ts` 加 `activity()`（GET /activity 的原型，核心 `activityEntries`）。头部「活动流 · 实时」与「Artifact 工作室」（经 host-sim 新加的 `mainAreaNavigation` 把左侧主区切到 Cowork）；类别 Chip；按天分组 + `N 条`；类别色点、HH:MM、label、text、detail + 目标链接（收件箱 / 计划 / 查看 / 工作室）；默认 7 条，「更早 N 条 ›」展开；底部说明。
- **偏差**：live 种子里没有合并事件（`cause = merged` 只在评审通过时产生，种子任务走 reviewPolicy none），所以现在四类有数据、「合并」筛选显示空提示。P7 第 6 项（模拟合并锁，done → merge_ready → done）会把合并事件放进种子，届时补断言与基线。
- e2e：新 `activity.spec.ts`（3 条行为 + 12 张基线）。

check 618/618、todo 0；e2e 228 全过（linux）。darwin 基线待本机更新。

## 评审

### 2026-12-06（Claude）

通过（P7 起全部由 Claude 写，自写自验）。
