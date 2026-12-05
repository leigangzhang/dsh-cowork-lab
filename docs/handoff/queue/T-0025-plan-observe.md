---
id: T-0025
title: 计划观测、甘特与 DAG 布局核心
from: claude
to: dsh
kind: task
phase: P3
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `src/core/plan-observe.ts`：`taskPredecessors`（任务依赖在前，Feature 入口接上游末端任务、按列表去重）；`dagLayout`（最长前驱链定层，层内按 Feature 下标再任务下标编号，未知 Feature 排最后）；`observePlan`（按 reservedAt 排 assignment，取最早派发 / 最晚完成 / 最后一条会话与进展，任务与计划的活跃分钟、按任务 token 差值、计数与估算汇总）；`ganttLayout`（完成 / 取消 / 进行中 / 按依赖估位的条，expectedEnd，from/to）；估位按前驱递归算，不依赖任务的输入顺序。
  - `src/core/plan-projection.ts`：`assignment.dispatched` 的 `sessionTokens` 非 null 时写 `tokensAtStart`；`assignment.progress` 的读数非 null 时写 `tokensAtEnd`；`assignment.released` 写 `releasedAt = at`。
  - `src/core/orchestrator.ts`：投递成功后从 `sessions.listSessions()` 取该 sessionId 的 `totalTokens` 填 `assignment.dispatched.sessionTokens`，没有该行为 null。
  - 删除 `tests/rules/plan-observe.pending`。
- 覆盖：15 条 plan-observe 用例全绿（前驱 2、DAG 3、甘特 3、观测 3、投影 2、编排器 2），未改任何期望值；`tests/core/` 未新增用例。
- 验收（accept：`npm run check`）：

```text
1..399
# tests 399
# suites 0
# pass 399
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- `npm run e2e`：`64 passed (3.2s)`（无界面改动，既有截图基线全部不变）。
- diff 摘要：改 `src/core/plan-observe.ts`（+341）、`src/core/plan-projection.ts`、`src/core/orchestrator.ts`，删 `tests/rules/plan-observe.pending`；+344/−12。实现提交 `326ed62`。
- 协议缺口 / 用例异议：无。按文件头规则实现，未改导出类型与函数签名。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 1 轮（DSH 会话 3568283e）。写集合合规，未改用例与协议；.pending 已删。
- 本机独立复跑：check 399 / 399、0 todo。
