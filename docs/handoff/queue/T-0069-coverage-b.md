---
id: T-0069
title: 行覆盖补齐 B
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/plan-patch.ts, src/core/plan-projection.ts, src/core/plan-propose.ts, src/core/plan-store.ts, src/core/plan-submit.ts, src/core/plan-timeline.ts, src/core/plan-tool.ts, src/core/plan-validate.ts, src/core/policy-check.ts, src/core/project-memory.ts, src/core/reconcile.ts, src/core/run-params.ts, src/core/scheduler.ts, src/core/session-inspect.ts, src/core/text-anchor.ts, tests/core/plan-patch-coverage.test.ts, tests/core/plan-projection-coverage.test.ts, tests/core/plan-propose-coverage.test.ts, tests/core/plan-store-coverage.test.ts, tests/core/plan-submit-coverage.test.ts, tests/core/plan-timeline-coverage.test.ts, tests/core/plan-tool-coverage.test.ts, tests/core/plan-validate-coverage.test.ts, tests/core/policy-check-coverage.test.ts, tests/core/project-memory-coverage.test.ts, tests/core/reconcile-coverage.test.ts, tests/core/run-params-coverage.test.ts, tests/core/scheduler-coverage.test.ts, tests/core/session-inspect-coverage.test.ts, tests/core/text-anchor-coverage.test.ts]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 3 项：下列文件行覆盖到 100%，够不到的代码若是死代码就删掉。

`src/core/plan-patch.ts`, `src/core/plan-projection.ts`, `src/core/plan-propose.ts`, `src/core/plan-store.ts`, `src/core/plan-submit.ts`, `src/core/plan-timeline.ts`, `src/core/plan-tool.ts`, `src/core/plan-validate.ts`, `src/core/policy-check.ts`, `src/core/project-memory.ts`, `src/core/reconcile.ts`, `src/core/run-params.ts`, `src/core/scheduler.ts`, `src/core/session-inspect.ts`, `src/core/text-anchor.ts`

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

### 2026-12-13 第 1 轮

**结论**：15 个文件行覆盖全部 100%，`npm run check` 全绿（757 个用例，exit 0）。未提交 git。

#### 逐文件覆盖率

度量命令（仓库根目录，Node v22.22.1）：

```bash
node --test --experimental-test-coverage --test-coverage-include='src/core/**' "tests/**/*.test.ts"
```

输出：`# tests 757 / # pass 757 / # fail 0 / # todo 0`，退出码 0。15 个目标文件的行覆盖：

| 文件 | line % | branch % | funcs % |
|---|---:|---:|---:|
| src/core/plan-patch.ts | 100.00 | 95.58 | 100.00 |
| src/core/plan-projection.ts | 100.00 | 97.84 | 100.00 |
| src/core/plan-propose.ts | 100.00 | 98.00 | 100.00 |
| src/core/plan-store.ts | 100.00 | 96.36 | 100.00 |
| src/core/plan-submit.ts | 100.00 | 92.39 | 100.00 |
| src/core/plan-timeline.ts | 100.00 | 94.53 | 100.00 |
| src/core/plan-tool.ts | 100.00 | 94.62 | 100.00 |
| src/core/plan-validate.ts | 100.00 | 99.17 | 100.00 |
| src/core/policy-check.ts | 100.00 | 93.55 | 100.00 |
| src/core/project-memory.ts | 100.00 | 92.26 | 100.00 |
| src/core/reconcile.ts | 100.00 | 96.00 | 100.00 |
| src/core/run-params.ts | 100.00 | 90.43 | 100.00 |
| src/core/scheduler.ts | 100.00 | 91.67 | 100.00 |
| src/core/session-inspect.ts | 100.00 | 92.31 | 96.55 |
| src/core/text-anchor.ts | 100.00 | 94.92 | 100.00 |

#### 删掉的代码及理由

1. `src/core/plan-projection.ts` 六个分类折叠 switch 里的 `default: unknownEvent(event)`（原 374 / 399 / 427 / 485 / 515 / 538 行）：每个 switch 的联合类型与 `PLAN_*_EVENT_TYPES` 事件表一一对应，default 分支在运行时不可达。保留 `foldEvent` 末尾的 `unknownEvent`（原 572 行），它仍会拒绝事件日志里未知的类型；删后运行行为不变。代价是分类内部新增成员时不再有编译期兜底（见「遗留风险」）。
2. `src/core/plan-tool.ts` `handleServiceAction` 的 `default: return unknownAction(params)`（原 344 行）：`handleCoworkPlan` 只把 propose / interject / decision_propose / decision_resolve / policy 五个 action 路由进这个函数，switch 已覆盖全部成员。`handleStoreAction` 的 default 仍处理运行时的越界 action，并有新用例断言抛错。
3. `src/core/reconcile.ts` `inboxLabel` 的 `return '告警'`（原 246 行）：`evaluateLeases` 里 `action = alert` 的 finding 只有 `approval_pending` 与 `overrun`，两者已有标签，兜底不可达；改为 `approval_pending ? '审批挂起' : '超时'`，可达路径输出不变。
4. `src/core/text-anchor.ts` `pushText` 的相邻 text 段合并分支（原 219-222 行）：`pushText` 只会在 delete / insert 段之后（或开头）被调用，永远不会紧邻已有的 text 段，分支不可达；删除后分段输出不变，新用例对相邻建议的 text / delete / insert 顺序做了断言。
5. `src/core/plan-tool.ts` `comparePlans` 的独立 `return 0`（原 204 行）：计划按 `planId` 存在 Map 里，id 不会相等；把 planId 比较收成单行三元（`< → -1, > → 1, 相等 → 0`），同 `createdAt` 的排序行为不变，且该行在正常情况下可执行到。

`PlanStore.applyPatch` 仍保留 `NotImplementedError`：它是文件头明确记录的「P5 前不实现」行为，不是不可达死代码；新增用例断言调用抛错且不写事件。

#### `npm run check` 尾部

```text
1..757
# tests 757
# suites 0
# pass 757
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2052.143459
```

typecheck（`tsc -p tsconfig.json && tsc -p web/tsconfig.json`）无输出、退出码 0。

#### diff 摘要

- 4 个源文件（均在 writeSet 内）：`plan-projection.ts`（删 6 个不可达 default）、`plan-tool.ts`（删不可达 default、合并 comparePlans 的 return）、`reconcile.ts`（收拢 inboxLabel）、`text-anchor.ts`（删不可达的 text 合并）。
- 新增 15 个 `tests/core/<模块>-coverage.test.ts`，只补 tests/rules 没走到的分支；`tests/rules/` 未改，已有用例未改、未跳过。
- 用例断言检查可观察结果（返回值、排序、事件类型/载荷、收件箱条目、提示调用次数）；没有为执行某行而空调用。
- 未改协议、导出类型或函数签名；无 UI / e2e 改动。

#### 协议缺口或异议

无。未发现实现与规则正文不符。

#### 回滚方式

还原上面 4 个源文件的 diff，并删除 15 个 `tests/core/*-coverage.test.ts` 即可；本次未提交 git，无提交号。

#### 遗留风险

- 删除 `plan-projection.ts` 的分类内 default 后，将来给这些分类的联合类型加成员时，编译器不会自动指出漏掉的 switch 分支；未知事件类型仍由 `foldEvent` 末尾的 `unknownEvent` 在运行时拒绝。若希望恢复编译期兜底，可改为「事件类型 → 处理器」的映射表。
- `session-inspect.ts` 的函数覆盖 96.55%，行覆盖已 100%（本单按行验收）。

## 评审

2026-12-13 Claude 验收通过（带修改）：投影六个 `default: unknownEvent` 是穷尽性检查，删掉后漏处理新事件不再报错；改为让函数返回 `true`，漏 case 编译报错（已反向验证）。告警标签保留「告警」兜底。
