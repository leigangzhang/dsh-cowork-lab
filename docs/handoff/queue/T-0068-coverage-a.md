---
id: T-0068
title: 行覆盖补齐 A
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/activity.ts, src/core/bus.ts, src/core/canvas-scene.ts, src/core/diagram-map.ts, src/core/dispatch-round.ts, src/core/document-projection.ts, src/core/document.ts, src/core/errors.ts, src/core/generated-docs.ts, src/core/inbox-resolve.ts, src/core/interjection.ts, src/core/orchestrator.ts, tests/core/activity-coverage.test.ts, tests/core/bus-coverage.test.ts, tests/core/canvas-scene-coverage.test.ts, tests/core/diagram-map-coverage.test.ts, tests/core/dispatch-round-coverage.test.ts, tests/core/document-projection-coverage.test.ts, tests/core/document-coverage.test.ts, tests/core/errors-coverage.test.ts, tests/core/generated-docs-coverage.test.ts, tests/core/inbox-resolve-coverage.test.ts, tests/core/interjection-coverage.test.ts, tests/core/orchestrator-coverage.test.ts]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 3 项：下列文件行覆盖到 100%，够不到的代码若是死代码就删掉。

`src/core/activity.ts`, `src/core/bus.ts`, `src/core/canvas-scene.ts`, `src/core/diagram-map.ts`, `src/core/dispatch-round.ts`, `src/core/document-projection.ts`, `src/core/document.ts`, `src/core/errors.ts`, `src/core/generated-docs.ts`, `src/core/inbox-resolve.ts`, `src/core/interjection.ts`, `src/core/orchestrator.ts`

度量（仓库根目录）：

```bash
node --test --experimental-test-coverage --test-coverage-include='src/core/**' "tests/**/*.test.ts"
```

## 约束

- 新用例放 `tests/core/<模块名>-coverage.test.ts`；不改、不删、不跳过已有用例，`tests/rules/` 不动。
- 断言要检查可观察的行为（返回值、事件、错误码），不能只为执行到那一行而调用；之后会对这些文件跑变异测试。
- 期望值依据源码文件头的规则；发现实现与规则不符时停下写明，不改期望去迁就实现。
- 删死代码时写明为什么到不了；不改导出的类型与签名。
- 只改本单列出的源文件与自己的新测试文件；另一张单同时在改别的文件。
- 不提交 git。

## 验收

- 列出的文件行覆盖 100%。
- `npm run check` 全绿。

## 交付

2026-12-13 / 第 1 轮（DSH）

### 结论

12 个文件行覆盖全部到 100%。`npm run check` exit 0：749 tests / 749 pass / 0 fail / 0 todo。新增 12 个 `tests/core/<模块>-coverage.test.ts`，未改、未删、未跳过已有用例，`tests/rules/` 未动。按工单约束未提交 git，改动留在工作区。

度量命令（仓库根目录，exit 0）：

```bash
node --test --experimental-test-coverage --test-coverage-include='src/core/**' "tests/**/*.test.ts"
```

### 逐文件覆盖率

| 文件 | line % | branch % | funcs % | 未覆盖行 |
|---|---:|---:|---:|---|
| `src/core/activity.ts` | 100.00 | 93.38 | 100.00 | — |
| `src/core/bus.ts` | 100.00 | 95.77 | 100.00 | — |
| `src/core/canvas-scene.ts` | 100.00 | 98.54 | 100.00 | — |
| `src/core/diagram-map.ts` | 100.00 | 92.71 | 100.00 | — |
| `src/core/dispatch-round.ts` | 100.00 | 100.00 | 100.00 | — |
| `src/core/document-projection.ts` | 100.00 | 98.61 | 100.00 | — |
| `src/core/document.ts` | 100.00 | 93.30 | 94.59 | — |
| `src/core/errors.ts` | 100.00 | 100.00 | 100.00 | — |
| `src/core/generated-docs.ts` | 100.00 | 85.00 | 100.00 | — |
| `src/core/inbox-resolve.ts` | 100.00 | 83.91 | 100.00 | — |
| `src/core/interjection.ts` | 100.00 | 96.10 | 100.00 | — |
| `src/core/orchestrator.ts` | 100.00 | 87.50 | 100.00 | — |

（本单只要求行覆盖；`document.ts` 的 funcs 未到 100 不影响验收。）

### 删掉的代码及理由

1. `src/core/activity.ts` 的 `planActivity`、`assetActivity` 各一个 `default: return null`：switch 的输入是封闭联合（`PlanEvent` 7 种、`AssetEvent` 5 种），每个成员都有 case，default 到不了。删除后 switch 仍穷尽；导出的类型与签名未动。
2. `src/core/canvas-scene.ts` 的 `isJsonValue` 末尾 `return false`：该函数只由 `parseCanvasScene` 处理 `JSON.parse` 的结果时调用，function / symbol / bigint / undefined 不可能出现，这一行到不了。改成 `return isRecord(value) && …`，非对象输入仍返回 false，所有可能输入的行为不变。
3. `src/core/inbox-resolve.ts` 的 `acceptTask` 里 `canTransition('suspect','running') / ('running','reported') / ('reported', final)` 三条守卫：当前 `TASK_TRANSITIONS` 里这三步都无条件允许（`suspect → running`、`running → reported`、`reported → in_review | done`），条件恒假，到不了。删除后事件序列不变；非法转换仍由投影拒绝。

`src/core/errors.ts` 的 `NotImplementedError` 没有删：`PlanStore.applyPatch` 是导出的公开占位入口，调用时仍会抛出它，属可达代码；已补 `errors-coverage.test.ts` 覆盖。

### 新增用例

- `tests/core/activity-coverage.test.ts`：撤回插话的条目字段；找不到被撤回插话时不生成条目。
- `tests/core/bus-coverage.test.ts`：投递键按消息与目标会话区分。
- `tests/core/canvas-scene-coverage.test.ts`：嵌套数组/对象字段解析；按元素合并时 `sameJson` 的数组等长相同、等长不同、长度不同三种结果。
- `tests/core/diagram-map-coverage.test.ts`：节点先出现再声明为 subgraph → 同一个 id 只留 cluster，行号合并。
- `tests/core/dispatch-round-coverage.test.ts`：调度结果引用不存在的 Feature → 报错且不分配 assignment。
- `tests/core/document-projection-coverage.test.ts`：重复批注、文字建议与元素建议 id 冲突（两种来源）、未知建议、已处理的元素建议。
- `tests/core/document-coverage.test.ts`：`reviseCanvas` 以历史修订为基准做三方合并；基准缺失 → `invalid_scene` 且不写事件。
- `tests/core/errors-coverage.test.ts`：`applyPatch` 抛出 `NotImplementedError`，消息与类名正确。
- `tests/core/generated-docs-coverage.test.ts`：同一时刻按 docId 升序；`lineDiff` 尾部删除/新增。
- `tests/core/inbox-resolve-coverage.test.ts`：active 计划再批准 → `illegal_state` 且条目保持打开；审批条目缺会话/审批信息 → `illegal_state` 且不调用宿主。
- `tests/core/interjection-coverage.test.ts`：撤回转发时投递失败仍写撤回事件；规则已被别处删掉时只写撤回事件。
- `tests/core/orchestrator-coverage.test.ts`：评审退回但指派没有会话 → 抛错，事件日志不变。

### `npm run check` 尾部

```text
ok 749 - ee194f02：6 阶段严格串行，两个执行会话，审批挂起只进收件箱，全部完成后计划 done
  ---
  duration_ms: 6.273417
  type: 'test'
  ...
1..749
# tests 749
# suites 0
# pass 749
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2014.155458
```

（exit 0。本单只动核心逻辑与单测，无界面改动，未跑 e2e。）

## 评审

2026-12-13 Claude 验收通过。
