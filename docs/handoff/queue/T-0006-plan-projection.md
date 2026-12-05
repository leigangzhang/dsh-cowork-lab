---
id: T-0006
title: 实现事件投影 projectEvents
from: claude
to: dsh
kind: task
phase: P0
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/plan-projection.ts` 补完 `projectEvents`；删除 `tests/rules/plan-projection.pending`（用例转为硬门禁）。提交 `c7ed63d`。
- 覆盖：严格 seq（必须大于 base.seq 与前一条）、plan.created/validated/status_changed/patched/policy_changed、feature.topic_bound、task.status_changed（用 `canTransition` 判非法转换；ready 记 readySince、pending 清空、dispatched attempts+1）、assignment.reserved/dispatched/progress/released、inbox.item_added/resolved；引用缺失、状态 from 不符、重复插入都抛 `ProjectionError`（带出错事件 seq）。`switch` 穷尽全部 20 种事件类型。
- 验收 1（accept：`npm run check`）：

```
1..155
# tests 155
# suites 0
# pass 155
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 205.586458
```

- 验收 2：`npm run e2e` → `8 passed (2.0s)`。

投影 30 条全部通过；无对用例期望值的异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：c7ed63d 只改 `src/core/plan-projection.ts` 并删 `.pending`。
- 复跑 `npm run check`：155 / 155，todo 0；`switch` 用 never 做了穷尽检查。
