---
id: T-0022
title: 实现运行参数 effectiveRunParams、validateRunParams、setRunParams
from: claude
to: dsh
kind: task
phase: P2
status: open
writeSet: [src/core/run-params.ts, src/core/plan-projection.ts, tests/rules/run-params.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按 `src/core/run-params.ts` 文件头实现 `effectiveRunParams`、`validateRunParams`、`createRunParamsCommand(deps).setRunParams`（`POST /plans/:planId/run-params` 的后端），并在 `plan-projection.ts` 里把新事件 `plan.run_params_changed` 按文件头表格那一行折叠进投影（现在是占位的抛错）。让 `tests/rules/run-params.test.ts` 的 22 条用例通过，删掉 `tests/rules/run-params.pending`。

## 约束

- 协议这次加了事件 `plan.run_params_changed { planId, rev, runParams }`（整体替换计划覆盖，rev + 1）。
- 不改导出的类型和签名；被拒时不写事件。已有的 plan-projection 用例行为不变。
- 期望 `npm run check` 全绿。

## 交付

## 评审
