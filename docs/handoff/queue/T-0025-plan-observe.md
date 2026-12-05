---
id: T-0025
title: 计划观测、甘特与 DAG 布局核心
from: claude
to: dsh
kind: task
phase: P3
status: open
writeSet: [src/core/plan-observe.ts, src/core/plan-projection.ts, src/core/orchestrator.ts, tests/rules/plan-observe.pending]
accept: [npm run check]
dependsOn: [T-0026]
created: 2026-12-05
---

## 目标

P3 三种视图（列表、甘特、DAG）和运行观测的数据都来自核心纯函数。规则写在文件头，用例在 `tests/rules/plan-observe.test.ts`（模块 plan-observe，15 条）。

1. `src/core/plan-observe.ts` 第二到第六节：`taskPredecessors`、`dagLayout`、`observePlan`、`ganttLayout`（第一节的 `activeMinutes`、`suspensionsFrom` 属于 T-0026，`observePlan` 要调用它，所以先做 T-0026）。
2. 投影（`plan-projection.ts` 文件头标 P3 的三处）：`assignment.dispatched` 的 sessionTokens 记作 tokensAtStart；`assignment.progress` 有读数时更新 tokensAtEnd；`assignment.released` 记 releasedAt。
3. 编排器（`orchestrator.ts` 文件头第 3 步的 P3 段）：投递成功后从 `sessions.listSessions()` 取该会话的 totalTokens 填 `assignment.dispatched.sessionTokens`，去掉现在的 `sessionTokens: null` 占位。

完成后删掉 `tests/rules/plan-observe.pending`。

## 约束

- 不改导出的类型和函数签名，不改用例期望值；有异议写在交付里。
- 协议已改好（`Assignment.releasedAt`、`assignment.dispatched.sessionTokens`、`host.suspended`），不要再动 `src/protocol/`。

## 交付

## 评审
