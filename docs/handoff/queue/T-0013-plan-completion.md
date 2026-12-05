---
id: T-0013
title: 编排器补计划收尾（全部任务完成后计划置为 done）
from: claude
to: dsh
kind: task
phase: P1
status: accepted
writeSet: [src/core/orchestrator.ts, tests/rules/plan-completion.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按 `src/core/orchestrator.ts` 文件头第 4 条，在 `runRound` 投递之后补「计划收尾」，让 `tests/rules/plan-completion.test.ts` 的 3 条用例和 P1 验收场景 `tests/scenarios/ee194f02.test.ts` 通过，然后删掉 `tests/rules/plan-completion.pending`。

## 约束

- 只改 `runRound`，经 `store.setPlanStatus` 写状态；不改已有 10 条编排器用例的行为。
- 全部 cancelled、没有 done 的计划不动。
- `tests/scenarios/ee194f02.test.ts` 是 P1 验收场景（Claude 写），不改；它通过就是 P1 后端验收通过。
- 期望 `npm run check` 225 / 225，todo 0。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/orchestrator.ts` 的 `runRound` 在投递循环之后补计划收尾；删除 `tests/rules/plan-completion.pending`（3 条用例转为硬门禁）。实现提交 `9a5ce8f`。
- 覆盖：投递完成后重新取快照，按快照顺序遍历 status 为 active 的计划；计划至少有一个任务、全部任务都是 done / cancelled、且至少一个 done 时调用 `store.setPlanStatus(planId, 'done', 'all_tasks_done')`；全部 cancelled 或仍有未完成任务时不动。状态只经 `setPlanStatus` 写，已有 10 条编排器用例行为不变。
- 验收（accept：`npm run check`）：

```
1..225
# tests 225
# suites 0
# pass 225
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- `node --test tests/rules/plan-completion.test.ts tests/scenarios/ee194f02.test.ts`：4 / 4 通过，todo 0。P1 验收场景通过：6 阶段严格串行，routes `create, reuse, reuse, reuse, rotate, reuse`，2 个执行会话，审批挂起只进收件箱，`masterWakes` 为空，收件箱只有 S3 blocker，最终计划 done（完成 6/6，待决 1）。
- `npm run e2e`：`15 passed (1.8s)`；本次不碰界面，无截图基线变更。
- diff 摘要：只改 `src/core/orchestrator.ts` 并删 `tests/rules/plan-completion.pending`；未改导出的类型与签名、协议、用例或期望值。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 3 轮（会话 0a20c13f 的第 2 轮，约 1 分 18 秒）。写集合合规：9a5ce8f 只改 `src/core/orchestrator.ts` 并删 `.pending`。
- 复跑 `npm run check`：225 / 225，todo 0；P1 验收场景 ee194f02 通过。
