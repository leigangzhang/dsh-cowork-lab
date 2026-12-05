---
id: T-0007
title: 实现 PlanStore 命令层（导入计划、改计划状态、快照）
from: claude
to: dsh
kind: task
phase: P0
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/plan-store.ts` 补完 `createPlanStore`；删除 `tests/rules/plan-store.pending`（用例转为硬门禁）。提交 `b73a806`。
- 覆盖：`snapshot()` 从事件日志折叠投影；`importPlan` 先跑 `validatePlanDraft`，再合并项目内 featureId/taskId 唯一性检查（每个冲突一条 duplicate_id），按 `PLAN_ISSUE_ORDER` 排序后凡有 error 即返回 `{ planId: null }`，不写事件、不推送、不消耗 id；通过则一次 `events.append` 写 `plan.created` + `plan.validated`，并逐条 `publisher.publish`。`setPlanStatus` 走 `PLAN_TRANSITIONS`，未知计划抛 `unknown_plan`、非法转换抛 `illegal_status`（被拒时不写事件）。`applyPatch` 保持 `NotImplementedError`。
- 验收（accept：`npm run check`）：

```
1..167
# tests 167
# suites 0
# pass 167
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 418.935583
```

- `npm run e2e`：`15 passed (3.6s)`。

PlanStore 12 条全部通过；无对用例期望值的异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：b73a806 只改 `src/core/plan-store.ts` 并删 `.pending`；没有 `as any`、没有读系统时间。
- 复跑 `npm run check`：167 / 167，todo 0；`npm run e2e`（linux）15 / 15。
