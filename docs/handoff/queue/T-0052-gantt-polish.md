---
id: T-0052
title: 甘特：图例、刻度切换与依赖提示
from: claude
to: dsh
kind: task
phase: P7
status: claimed
writeSet: [web/src/panel/plan-gantt.tsx, web/src/panel/plan-gantt-styles.ts, e2e/plan-gantt.spec.ts, e2e/__screenshots__/plan-gantt.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

按设计稿「计划 · 甘特视图」补齐 T-0028 的甘特（不改协议、不改 core 的 ganttLayout）：

1. 头部一行：左「预计完成 <时间>」（所有 bar 的最晚结束，取 layout），右侧分段「小时 / 天」与「适应」按钮：小时 = 现在的刻度；天 = 按天刻度（跨度不足一天时禁用）；适应 = 把整段时间缩到面板宽度、不横向滚动。
2. 底部图例：实际运行 / 已完成 / 预计 / 取消，样式与条一致（设计稿还有「空闲未上报、等审批、阻塞、关键路径」，需要新数据，先不做，Claude 记待办）。
3. 悬停条：在现有提示里加「前驱 T1、T2 · 后继 T6」。
4. 受阻（blocked）的任务：条用 `var(--cwk-danger)` 描边并在条后写状态文字（例「受阻」）；有待处理收件箱项的条后写「待审核」。
5. e2e：刻度切换、适应、悬停依赖；截图默认 / 天刻度 × 亮暗 × 宽窄。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

## 评审
