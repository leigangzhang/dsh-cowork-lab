---
id: T-0018
title: 实现对账 watchdogLedger 与 createReconciler
from: claude
to: dsh
kind: task
phase: P2
status: open
writeSet: [src/core/reconcile.ts, tests/rules/reconcile.pending]
accept: [npm run check]
dependsOn: [T-0016]
created: 2026-12-05
---

## 目标

按 `src/core/reconcile.ts` 文件头的规则实现 `watchdogLedger`（纯函数）和 `createReconciler(deps).reconcile({ dryRun })`，让 `tests/rules/reconcile.test.ts` 的 20 条用例通过，然后删掉 `tests/rules/reconcile.pending`。依赖 T-0016 的 `evaluateLeases`。

## 约束

- 不改导出的类型和签名；不改 orchestrator.ts（对账是独立的 Reconciler，由宿主在启动和每个看门狗 tick 调用）。
- 状态转换只走 TASK_TRANSITIONS 允许的；每条 finding 的事件一次 append，写入后逐条推送。
- 注入（prompt）在 append 之后；prompt 抛错吞掉，继续下一条 finding。
- 协议这次加了 `watchdog.signal` 的 key / action / sessionId / dryRun / inboxItemId 和 `InboxItem.sessionId`（可选），`WatchdogAction` 移到了协议（`src/protocol/events.ts`）。T-0016 交付后 Claude 会把 `src/core/watchdog.ts` 里的同名类型改成从协议导入，不影响实现。
- 期望 `npm run check` 全绿。

## 交付

## 评审
