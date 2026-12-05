---
id: T-0013
title: 编排器补计划收尾（全部任务完成后计划置为 done）
from: claude
to: dsh
kind: task
phase: P1
status: open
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

## 评审
