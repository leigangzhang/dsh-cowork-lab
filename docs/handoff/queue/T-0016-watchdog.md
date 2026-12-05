---
id: T-0016
title: 实现看门狗 evaluateLeases
from: claude
to: dsh
kind: task
phase: P2
status: accepted
writeSet: [src/core/watchdog.ts, tests/rules/watchdog.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按 `src/core/watchdog.ts` 文件头的规则实现 `evaluateLeases`，让 `tests/rules/watchdog.test.ts` 的 39 条用例通过，然后删掉 `tests/rules/watchdog.pending`。

## 约束

- 纯函数，不读时钟（用 `input.now`），不改导出的类型、常量和签名。
- 时间比较一律「≥ 时限」触发；60 分钟限频窗口是 `at > now − 60 分钟`，冷却是 `at > now − 10 分钟`。
- evidence 是给人看的一句话（写清信号、时间差和时限），用例只要求非空。
- 期望 `npm run check` 全绿；bus 用例在 T-0017 完成前仍是 todo。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：`src/core/watchdog.ts` 按文件头补全 `evaluateLeases`（候选过滤、lost_session、审批挂起、不计时状态、stale_dispatch / silent_idle / stalled 与处置阶梯、overrun、policies_behind）；删 `tests/rules/watchdog.pending`。实现提交 `d718ed9`。
- 验收（accept：`npm run check`）：

```text
1..356
# tests 356
# suites 0
# pass 264
# fail 0
# cancelled 0
# skipped 0
# todo 92
```

  264 个通过里含本工单的 39 条看门狗用例；92 个 todo 是 T-0017 的 33 条消息总线用例（`bus.pending` 由 T-0017 交付时删除）加上上游 P2 第二批起新增的 59 条规则用例。
- diff 摘要：只改 `src/core/watchdog.ts`、删 `tests/rules/watchdog.pending`。按上游 P2 第二批的协议变更，`WatchdogAction` 改为从 `src/protocol/events.ts` 引用并在核心重导出（该类型已由 Claude 提升到协议），核心不再另定义同义类型；未改常量、函数签名和用例期望值，未自行改协议。
- 协议缺口 / 用例异议：无。39 条看门狗用例一次通过，没有需要修改期望值的地方。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 1 轮。写集合合规：只改 `src/core/watchdog.ts`（含把 WatchdogAction 改为从协议重导出），删 `.pending`。
- 云端复跑 `npm run check`：356 / 317 通过、0 失败、39 todo（剩余是 T-0019、T-0022），39 条看门狗用例全绿。
