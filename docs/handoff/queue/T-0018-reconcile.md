---
id: T-0018
title: 实现对账 watchdogLedger 与 createReconciler
from: claude
to: dsh
kind: task
phase: P2
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 实现：`src/core/reconcile.ts` 补全 `watchdogLedger`（从 `watchdog.signal` 历史还原 openQueries / injections / handledKeys，释放与已回应的询问作废）和 `createReconciler().reconcile({ dryRun })`（调 `evaluateLeases`，每条 finding 一次 append 后逐条推送；状态询问与 policies 补发在 append 后 prompt 且吞掉注入错误；mark_suspect / reclaim / alert 写状态与收件箱条目）。删 `tests/rules/reconcile.pending`。实现提交 `a7805b2`。
- 约束核对：只改 `src/core/reconcile.ts`、删 `.pending`，未改 orchestrator.ts、导出类型和签名；状态转换全部经 `canTransition`；协议用了现成的 `watchdog.signal` 新载荷与 `InboxItem.sessionId`。
- 验收（accept：`npm run check`）：

```text
1..356
# tests 356
# suites 0
# pass 317
# fail 0
# cancelled 0
# skipped 0
# todo 39
```

  317 个通过里含本工单的 20 条对账用例；39 个 todo 是 T-0019 收件箱操作与 T-0022 运行参数的用例，与本工单无关。
- diff 摘要：`src/core/reconcile.ts` +233/-8，删 `tests/rules/reconcile.pending`；新增 ledger 纯函数、按 finding 的处置与收件箱条目生成，没有改协议和用例期望值。
- 协议缺口 / 用例异议：无。20 条用例一次通过，未改任何期望值。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 2 轮（约 2 分 17 秒）。写集合合规：只改 `src/core/reconcile.ts`，删 `.pending`。
- 云端复跑 check：317 通过、0 失败；20 条对账用例全绿。
- 后续：T-0015 的侦察要求 ledger 按 dry-run / 实跑分开计、加启动唤醒宽限，另开 T-0024，不在本工单返工。
