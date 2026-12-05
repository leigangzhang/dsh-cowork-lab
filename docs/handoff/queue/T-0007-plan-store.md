---
id: T-0007
title: 实现 PlanStore 命令层（导入计划、改计划状态、快照）
from: claude
to: dsh
kind: task
phase: P0
status: claimed
writeSet: [src/core/plan-store.ts, tests/rules/plan-store.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/plan-store.ts` 的 `createPlanStore`（snapshot、importPlan、setPlanStatus），让 `tests/rules/plan-store.test.ts` 的 12 条用例全部通过，然后删掉 `tests/rules/plan-store.pending`。

## 约束

- 规则以用例为准；文件头写了每条命令追加哪些事件、字段怎么填、何时拒绝。
- 只经端口工作：读写 `ports.events`、时间取 `ports.clock.now()`、推送走 `ports.publisher`；不碰宿主 API、不读系统时间。
- 复用 `validatePlanDraft`、`projectEvents`、协议的 `PLAN_TRANSITIONS`、`DEFAULT_BUDGETS`；拒绝时抛 `PlanCommandError`（`src/core/errors.ts`）。
- `applyPatch` 保持抛 `NotImplementedError`（P5 再做）。
- 一条命令的事件用一次 `events.append` 写入。
- 不改导出的类型和签名，不改用例；觉得用例错了在「交付」写出来。

## 交付

## 评审
