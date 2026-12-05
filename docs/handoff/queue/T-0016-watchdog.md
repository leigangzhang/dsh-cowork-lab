---
id: T-0016
title: 实现看门狗 evaluateLeases
from: claude
to: dsh
kind: task
phase: P2
status: open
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

## 评审
