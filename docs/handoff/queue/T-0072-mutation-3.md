---
id: T-0072
title: 处理存活变异 第 3 组（195 个）
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/plan-timeline.ts, src/core/generated-docs.ts, src/core/run-params.ts, src/core/activity.ts, src/core/document-tool.ts, src/core/orchestrator.ts, src/core/policy-check.ts, src/core/reconcile.ts, src/core/plan-projection.ts, tests/core/plan-timeline-mutation.test.ts, tests/core/generated-docs-mutation.test.ts, tests/core/run-params-mutation.test.ts, tests/core/activity-mutation.test.ts, tests/core/document-tool-mutation.test.ts, tests/core/orchestrator-mutation.test.ts, tests/core/policy-check-mutation.test.ts, tests/core/reconcile-mutation.test.ts, tests/core/plan-projection-mutation.test.ts, docs/handoff/mutation/T-0072.md]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 7 项：处理变异测试在下列文件上的存活变异。清单在工作区 `.dsh-cowork/survivors.json`（文件、行列、算子、指纹）。

`src/core/plan-timeline.ts`, `src/core/generated-docs.ts`, `src/core/run-params.ts`, `src/core/activity.ts`, `src/core/document-tool.ts`, `src/core/orchestrator.ts`, `src/core/policy-check.ts`, `src/core/reconcile.ts`, `src/core/plan-projection.ts`

## 处置顺序（前一步成立就不进入下一步）

1. **补行为测试**：断言被测代码返回、写入或拒绝的东西（期望值依据源码文件头的规则），不为执行到某行而调用。
2. **删死代码**：能证明分支到不了或语句多余时删除，不改变行为。注意：类型上的穷尽性检查（`never`）不是死代码。
3. **登记等价**：对任何输入都不改变可观察行为。类别只有 `semantic-identity`（写明取值域从哪来）、`redundant-guard`（写明守住它的 `文件:行`）、`unreachable-branch`（写明类型或不变量）。「难构造」「只影响文案」「只在故障时有差别」不算等价。
4. **登记测试债务**：确实有缺口但本单不补，写明原因与退出条件。
5. 变异暴露出实现与规则不符时停下写明，不在本单改行为。

## 做法

复跑单个文件（仓库根目录；只读使用仓库外的运行器）：

```bash
DSH_MUTATION_CACHE="$PWD/.dsh-cowork/cache" node /Users/ray/Workspace/dsh-cowork/.dsh-cowork/claude-wt/v06-x/scripts/evidence/mutation.mjs --root "$PWD" --files 'src/core/<文件>.ts' --tests 'tests/**/*.test.ts' --concurrency 2
```

账本写在 `.dsh-cowork/mutation/`。另有三个会话在同时跑，不要提高并发。运行器起不来（权限或沙箱）时停下写明，不要自写替代品当作结果。

## 约束

- 新用例放 `tests/core/<模块名>-mutation.test.ts`；不改、不删、不跳过已有用例，`tests/rules/` 不动。
- 不改导出的类型与签名；只改本单列出的源文件与自己的新文件。
- 不提交 git。

## 验收

- 每个存活变异落在上面四类之一；`docs/handoff/mutation/T-0072.md` 写逐文件的「处理前存活 / 补测试杀死 / 删除 / 等价 / 债务」计数，和等价、债务的逐条表（文件、行、算子、指纹、类别或原因）。
- 逐文件复跑的账本里，剩余 `survived` 与登记的等价、债务条数一致。
- `npm run check` 全绿。

## 交付

### 2026-12-13 第 1 轮

**结果**：195 个存活变异全部落位——补行为测试杀死 127 个，登记等价 68 个，删除 0 个，测试债务 0 个。另复跑出 5 个 timeout 变异（循环条件被改成恒真，进程不终止），不属于原 195 个存活项，已在报告里单列。没有发现实现与规则不符，也没有改导出类型/签名。

**改动**
- 新增 9 个用例文件：`tests/core/plan-timeline-mutation.test.ts`、`generated-docs-mutation.test.ts`、`run-params-mutation.test.ts`、`activity-mutation.test.ts`、`document-tool-mutation.test.ts`、`orchestrator-mutation.test.ts`、`policy-check-mutation.test.ts`、`reconcile-mutation.test.ts`、`plan-projection-mutation.test.ts`。
- 新增逐文件计数、等价逐条表与 timeout 说明：`docs/handoff/mutation/T-0072.md`。
- 未删除源码，未改已有用例，未改 `tests/rules/`，未提交 git。

**验收证据**
- `npm run check`：typecheck 通过；tests 864 / pass 864 / fail 0 / todo 0（exit 0）。
- 全量复跑（9 文件、`--no-cache-read`、concurrency 2）：
  `PASS test:mutation: 1576 mutants, 1503 killed, 68 survived, 0 equivalent, 5 timeout (9 rechecked), 0 invalid`
  账本：`.dsh-cowork/mutation/2026-12-13T09-41-26Z.json`（镜像 `.dsh-cowork/t72-final.json`）。
- 逐文件 survived 与登记等价条数一致（合计 68 = 68）；`npm run handoff -- check`：73 张工单检查通过。

**回滚**：删除上述 9 个新测试文件与 `docs/handoff/mutation/T-0072.md` 即可；源码零改动。

**遗留**：`git status` 只有上述新增文件和本工单；按要求未提交。

## 评审

2026-12-13 Claude 验收通过：全量复跑与登记一致；等价登记另经 T-0074 / T-0075 独立复核，结论以复核报告为准。
