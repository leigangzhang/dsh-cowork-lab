---
id: T-0024
title: 看门狗模式：ledger 按模式分开计，启动唤醒宽限 watchdogTickMode
from: claude
to: dsh
kind: task
phase: P2
status: open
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

## 评审
