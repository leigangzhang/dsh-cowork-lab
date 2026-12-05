---
id: T-0019
title: 实现收件箱操作 createInboxResolver
from: claude
to: dsh
kind: task
phase: P2
status: accepted
writeSet: [src/core/inbox-resolve.ts, tests/rules/inbox-resolve.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按 `src/core/inbox-resolve.ts` 文件头的规则实现 `createInboxResolver(deps).resolve({ itemId, actionId, note })`（面板 `POST /inbox/:itemId/resolve` 的后端），让 `tests/rules/inbox-resolve.test.ts` 的 17 条用例通过，然后删掉 `tests/rules/inbox-resolve.pending`。

## 约束

- 不改导出的类型和签名；拒绝抛 `InboxResolveError`（`src/core/errors.ts` 已有），被拒时不写事件、不调宿主。
- 状态转换只走 TASK_TRANSITIONS / PLAN_TRANSITIONS；全部事件一次 append，写入后逐条推送；投递在 append 之后，抛错吞掉。
- 协议这次加了 `TaskTransitionCause` 'requeued' 和 `assignment.released` 的 reason 'requeued'。
- 与 T-0018 写集合不重叠，可以同一回合做。期望 `npm run check` 全绿。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：`src/core/inbox-resolve.ts` 补全 `createInboxResolver().resolve({ itemId, actionId, note })`。按顺序拒绝 unknown_item / already_resolved / unknown_action / note_required / illegal_state；通过后一次 append 先写 `inbox.item_resolved`，再按 approve / answer / cancel / requeue / accept / revise 推进计划或任务（全部经 `PLAN_TRANSITIONS` / `canTransition`），写入后逐条推送；投递在 append 之后，抛错吞掉。删 `tests/rules/inbox-resolve.pending`。实现提交 `b68c714`。
- 约束核对：只改 `src/core/inbox-resolve.ts`、删 `.pending`，未改导出类型和签名；被拒时没有写事件、没有调用宿主（用例的重拒检查通过）。
- 验收（accept：`npm run check`）：

```text
1..356
# tests 356
# suites 0
# pass 334
# fail 0
# cancelled 0
# skipped 0
# todo 22
```

  334 个通过里含本工单的 17 条收件箱操作用例；22 个 todo 是 T-0022 运行参数的用例，与本工单无关。
- diff 摘要：`src/core/inbox-resolve.ts` +208/-5，删 `tests/rules/inbox-resolve.pending`；新增拒绝顺序、各操作的处置与投递、收件箱关闭事件，没有改协议和用例期望值。
- 协议缺口 / 用例异议：无。17 条用例一次通过，未改任何期望值。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 3 轮。写集合合规：只改 `src/core/inbox-resolve.ts`，删 `.pending`。
- 云端复跑 check：367 / 335 通过、0 失败、32 todo（T-0022、T-0024）；17 条收件箱操作用例全绿。
