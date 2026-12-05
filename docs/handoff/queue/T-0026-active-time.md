---
id: T-0026
title: 活跃时间：宿主睡眠不计入 overrun 与观测
from: claude
to: dsh
kind: task
phase: P3
status: open
writeSet: [src/core/plan-observe.ts, src/core/watchdog.ts, src/core/reconcile.ts, tests/rules/active-time.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

P2 已知问题：睡眠时间计入 overrun 的墙钟。P3 新事件 `host.suspended { from, to }` 记录宿主没跑 tick 的一段，overrun 和运行观测都按活跃时间算。用例 `tests/rules/active-time.test.ts`（模块 active-time，17 条）。

1. `src/core/plan-observe.ts` 第一节：`activeMinutes`、`suspensionsFrom`。
2. `src/core/watchdog.ts` 第 5 步：overrun 用 `activeMinutes(startedAt, now, input.suspensions)`。
3. `src/core/reconcile.ts` 第 1a、2 步：`reconcile({ dryRun, resumedFrom })` 在 resumedFrom 早于 now 时先写并推送 `host.suspended`；evaluateLeases 的 suspensions 取 `suspensionsFrom(events)`（去掉现在的 `suspensions: []` 占位）。

完成后删掉 `tests/rules/active-time.pending`。

## 约束

- 和 T-0025 共用 `plan-observe.ts`：先做本工单，再做 T-0025。
- 不改签名和期望值；`live.ts` 不用改（resumedFrom 可缺省）。

## 交付

## 评审
