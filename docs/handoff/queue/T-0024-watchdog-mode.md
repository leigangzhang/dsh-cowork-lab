---
id: T-0024
title: 看门狗模式：ledger 按模式分开计，启动唤醒宽限 watchdogTickMode
from: claude
to: dsh
kind: task
phase: P2
status: accepted
writeSet: [src/core/reconcile.ts, tests/rules/watchdog-mode.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

T-0015 侦察（`docs/handoff/probes/P2-a.md`）的两条结论落到规则：

1. `watchdogLedger` 只计 `payload.dryRun === input.dryRun` 的信号（`LedgerInput.dryRun` 已加，`createReconciler` 已传入）。
2. 新纯函数 `watchdogTickMode({ lastTickAt, now, tickSeconds, dryRun })`：进程刚启动或间隔超过 max(2 × tick, 120 秒) 时按 dry-run 跑这一 tick。

规则见 `src/core/reconcile.ts` 文件头第一节和 `watchdogTickMode` 的注释；让 `tests/rules/watchdog-mode.test.ts` 的 10 条用例通过，删掉 `tests/rules/watchdog-mode.pending`。

## 约束

- 已有的 20 条对账用例行为不变（两条 dry-run 用例已改为传 `dryRun: true`）。
- 不改导出的类型和签名。期望 `npm run check` 全绿。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：`src/core/reconcile.ts` 的 `watchdogLedger` 只计 `payload.dryRun === input.dryRun` 的历史信号；新增 `watchdogTickMode`：`lastTickAt` 为 null 或 `now − lastTickAt > max(2 × tickSeconds, 120 秒)` 时 `resumed = true`，`dryRun = 配置 dryRun || resumed`。删 `tests/rules/watchdog-mode.pending`。实现提交 `41ab6a0`。
- 覆盖：dry-run 与实跑的 ledger 互不影响；启动/唤醒宽限 tick 只记信号；`tickSeconds` 更大时宽限线随 2×tick 变化；dry-run 记过的询问不会让切到实跑后直接跳到 `mark_suspect`（第 10 条集成用例）。
- 验收（accept：`npm run check`）：

```text
1..367
# tests 367
# suites 0
# pass 345
# fail 0
# cancelled 0
# skipped 0
# todo 22
```

  345 个通过里含本工单的 10 条看门狗模式用例与原有 20 条对账用例；22 个 todo 是 T-0022 运行参数用例（本工单提交时尚未删它的 `.pending`）。
- diff 摘要：只改 `src/core/reconcile.ts`、删 `tests/rules/watchdog-mode.pending`；未改导出类型和签名，未改用例期望值。
- 协议缺口 / 用例异议：无。10 条用例一次通过，未改任何期望值。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 4 轮。写集合合规：只改 `src/core/reconcile.ts`，删 `.pending`。10 条用例全绿。
- 云端复跑：check 367 / 367 通过、0 todo；e2e 46 / 46。
