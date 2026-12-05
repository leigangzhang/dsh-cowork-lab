---
id: T-0009
title: 实现派发轮（调度器 + 路由器 → 事件与投递清单）
from: claude
to: dsh
kind: task
phase: P1
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/dispatch-round.ts` 补完 `planDispatchRound`；删除 `tests/rules/dispatch-round.pending`（用例转为硬门禁）。提交 `ffbaef1`。
- 覆盖：先跑 `scheduleRound`，promotions 写 `pending → ready`（deps_met）且排在最前；按 reservations 顺序调 `routeTask`，wait 只记 `waiting`（不写事件、不消耗 assignmentId），reuse/create/rotate 写 `assignment.reserved`（租约 = now + dispatchToStartMinutes，`startToDoneMinutes` = 规模估算 × 2）与 `ready → reserved`，记入 `dispatches`；同轮内被 reuse/rotate 的主题在 runtime 副本里置 running（缺条目时补一条），不改输入；事件统一 `projectId` / `actor: 'plugin'` / `at: now`。
- 验收（accept：`npm run check`）：

```
1..200
# tests 200
# suites 0
# pass 200
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 609.120958
```

- `npm run e2e`：`15 passed (3.1s)`。

派发轮 11 条全部通过；无对用例期望值的异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：ffbaef1 只改 `src/core/dispatch-round.ts` 并删 `.pending`；复用 scheduleRound / routeTask，没有转型和系统时间。
- 复跑 `npm run check`：200 / 200，todo 0。
