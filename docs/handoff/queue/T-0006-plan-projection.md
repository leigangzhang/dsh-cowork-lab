---
id: T-0006
title: 实现事件投影 projectEvents
from: claude
to: dsh
kind: task
phase: P0
status: claimed
writeSet: [src/core/plan-projection.ts, tests/rules/plan-projection.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/plan-projection.ts` 的 `projectEvents`，让 `tests/rules/plan-projection.test.ts` 的 30 条用例全部通过，然后删掉 `tests/rules/plan-projection.pending`。

## 约束

- 规则以用例为准；每种事件怎么折叠写在 `src/core/plan-projection.ts` 文件头。
- 严格模式：日志与投影对不上就抛 `ProjectionError`（`src/core/errors.ts`，带出错事件的 seq）。任务状态转换用 `src/core/task-state.ts` 的 `canTransition` 判定。
- 纯函数：不修改 base 和 `EMPTY_PROJECTION`，返回新的 Map；用 `switch (event.type)` 时让 TypeScript 做穷尽检查。
- 不改导出的类型和签名，不改用例；觉得用例错了在「交付」写出来。

## 交付

## 评审
