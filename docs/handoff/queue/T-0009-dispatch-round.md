---
id: T-0009
title: 实现派发轮（调度器 + 路由器 → 事件与投递清单）
from: claude
to: dsh
kind: task
phase: P1
status: claimed
writeSet: [src/core/dispatch-round.ts, tests/rules/dispatch-round.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/dispatch-round.ts` 的 `planDispatchRound`，让 `tests/rules/dispatch-round.test.ts` 的 11 条用例全部通过，然后删掉 `tests/rules/dispatch-round.pending`。

## 约束

- 规则以用例为准，正文在文件头。纯函数：不碰端口、不读系统时间，时间只用 `input.now`。
- 复用 `scheduleRound`、`routeTask`、协议的 `SIZE_ESTIMATE_MINUTES`；不复制它们的逻辑。
- 「同轮占用」只改本轮内部的 runtime 副本，不改输入。
- 不改导出的类型和签名，不改用例；觉得用例错了在「交付」写出来。
- 与 T-0010 并行，写集合不相交。

## 交付

## 评审
