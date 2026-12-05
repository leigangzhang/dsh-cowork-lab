---
id: T-0026
title: 活跃时间：宿主睡眠不计入 overrun 与观测
from: claude
to: dsh
kind: task
phase: P3
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `src/core/plan-observe.ts`：`suspensionsFrom` 按 seq 升序取 `host.suspended`、丢弃 `to ≤ from`；`activeMinutes` 把各段睡眠裁到区间内后合并重叠再扣，重叠段只扣一次，`to ≤ from` 返回 0，不取整。
  - `src/core/watchdog.ts`：overrun 的耗时改为 `activeMinutes(startedAt, now, input.suspensions)`，其余时限仍按墙钟。
  - `src/core/reconcile.ts`：`reconcile({ dryRun, resumedFrom })` 在 `resumedFrom` 非 null 且早于 now 时先 append + 推送 `host.suspended`（actor `watchdog`，at = now；dry-run 也写），再读事件；`evaluateLeases` 的 `suspensions` 改为 `suspensionsFrom(events)`。
  - 删除 `tests/rules/active-time.pending`。
- 覆盖：17 条 active-time 用例全绿（活跃分钟 10 条、suspensionsFrom 1 条、看门狗 3 条、对账 3 条），未改任何期望值。
- 验收（accept：`npm run check`）：

```text
1..399
# tests 399
# suites 0
# pass 384
# fail 0
# cancelled 0
# skipped 0
# todo 15
```

  15 个 todo 是尚未实现的 plan-observe 用例（T-0025）。
- `npm run e2e`：`64 passed (3.5s)`（后端改动，界面基线无变化）。
- diff 摘要：改 `src/core/plan-observe.ts`、`src/core/watchdog.ts`、`src/core/reconcile.ts`，删 `tests/rules/active-time.pending`；+54/−12。实现提交 `1c88f08`。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 1 轮（DSH 会话 3568283e）。写集合合规，未改用例与协议；.pending 已删。
- 本机独立复跑：check 399 / 399、0 todo。
