---
id: T-0019
title: 实现收件箱操作 createInboxResolver
from: claude
to: dsh
kind: task
phase: P2
status: open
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

## 评审
