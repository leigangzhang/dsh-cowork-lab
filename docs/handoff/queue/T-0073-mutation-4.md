---
id: T-0073
title: 处理存活变异 第 4 组（194 个）
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/plan-patch.ts, src/core/project-memory.ts, src/core/inbox-resolve.ts, src/core/notifications.ts, src/core/studio.ts, src/core/plan-validate.ts, src/core/plan-tool.ts, src/core/bus.ts, src/core/plan-submit.ts, src/core/dispatch-round.ts, src/core/task-state.ts, tests/core/plan-patch-mutation.test.ts, tests/core/project-memory-mutation.test.ts, tests/core/inbox-resolve-mutation.test.ts, tests/core/notifications-mutation.test.ts, tests/core/studio-mutation.test.ts, tests/core/plan-validate-mutation.test.ts, tests/core/plan-tool-mutation.test.ts, tests/core/bus-mutation.test.ts, tests/core/plan-submit-mutation.test.ts, tests/core/dispatch-round-mutation.test.ts, tests/core/task-state-mutation.test.ts, docs/handoff/mutation/T-0073.md]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 7 项：处理变异测试在下列文件上的存活变异。清单在工作区 `.dsh-cowork/survivors.json`（文件、行列、算子、指纹）。

`src/core/plan-patch.ts`, `src/core/project-memory.ts`, `src/core/inbox-resolve.ts`, `src/core/notifications.ts`, `src/core/studio.ts`, `src/core/plan-validate.ts`, `src/core/plan-tool.ts`, `src/core/bus.ts`, `src/core/plan-submit.ts`, `src/core/dispatch-round.ts`, `src/core/task-state.ts`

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

- 每个存活变异落在上面四类之一；`docs/handoff/mutation/T-0073.md` 写逐文件的「处理前存活 / 补测试杀死 / 删除 / 等价 / 债务」计数，和等价、债务的逐条表（文件、行、算子、指纹、类别或原因）。
- 逐文件复跑的账本里，剩余 `survived` 与登记的等价、债务条数一致。
- `npm run check` 全绿。

## 交付

2026-12-13 第 1 轮（DSH）

处置完成：194 个存活变异 → 补测试杀死 **116**、删除 **0**、登记等价 **78**、登记债务 **0**。逐文件复跑的 `survived` 与登记的等价条数一致；另有 6 个 timeout（plan-validate 5、plan-patch 1）由变异导致的死循环触发，不计入存活。

- 报告：`docs/handoff/mutation/T-0073.md`（逐文件计数、78 条等价逐条表）
- 新增测试：`tests/core/` 下 11 个 `<模块>-mutation.test.ts`；未改、未删、未跳过已有用例，`tests/rules/` 未动
- diff 摘要：只新增上述测试文件与 `docs/handoff/mutation/T-0073.md`；`src/core/` 源码零改动；未提交 git
- 复跑账本 runId：`2026-12-13T09-02-39Z`（bus）、`09-01-52Z`（dispatch-round）、`09-48-30Z`（inbox-resolve）、`09-04-03Z`（notifications）、`09-22-47Z`（plan-patch）、`09-33-10Z`（plan-submit）、`09-36-55Z`（plan-tool）、`09-37-40Z`（plan-validate）、`09-45-35Z`（project-memory）、`09-06-35Z`（studio）、`09-01-48Z`（task-state）
- `npm run check` 尾部：

```text
# tests 854
# pass 854
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

协议缺口或对规则用例的异议：无。

## 评审

2026-12-13 Claude 验收通过：全量复跑与登记一致；等价登记另经 T-0074 / T-0075 独立复核，结论以复核报告为准。
