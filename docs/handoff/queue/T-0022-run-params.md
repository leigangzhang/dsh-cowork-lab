---
id: T-0022
title: 实现运行参数 effectiveRunParams、validateRunParams、setRunParams
from: claude
to: dsh
kind: task
phase: P2
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 实现：`src/core/run-params.ts` 补全 `effectiveRunParams`（浅合并，值为 undefined 的键不算覆盖，`overridden` 按 `RUN_PARAM_KEYS` 顺序）、`validateRunParams`（按固定键序与嵌套字段序返回 `{ field, code }`，含黑名单时段格式、模型非空、预算与轮换线约束）、`createRunParamsCommand().setRunParams`（计划不存在抛 `unknown_plan`；校验失败只返回问题；空补丁不写事件；合格时一次写 `plan.run_params_changed` 并推送）。`src/core/plan-projection.ts` 把 `plan.run_params_changed` 折叠为 `rev`、`runParams` 整体替换和 `updatedAt`。删 `tests/rules/run-params.pending`。实现提交 `9e08c4a`。
- 验收（accept：`npm run check`）：

```text
1..367
# tests 367
# suites 0
# pass 367
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

  367 个通过里含本工单的 22 条运行参数用例；原有 plan-projection 用例未改，仍全绿。
- diff 摘要：改 `src/core/run-params.ts`、`src/core/plan-projection.ts`，删 `tests/rules/run-params.pending`；未改导出类型和签名，未改用例期望值，未改协议。
- 协议缺口 / 用例异议：无。22 条用例一次通过，未改任何期望值。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 4 轮。写集合合规：`src/core/run-params.ts`、`src/core/plan-projection.ts`，删 `.pending`。22 条用例全绿。
- 云端复跑：check 367 / 367 通过、0 todo；e2e 46 / 46。
