---
id: T-0071
title: 处理存活变异 第 2 组（196 个）
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/runtime-view.ts, src/core/document.ts, src/core/canvas-scene.ts, src/core/plan-store.ts, src/core/router.ts, src/core/approval-tracker.ts, src/core/plan-propose.ts, src/core/document-projection.ts, src/core/merge-flow.ts, tests/core/runtime-view-mutation.test.ts, tests/core/document-mutation.test.ts, tests/core/canvas-scene-mutation.test.ts, tests/core/plan-store-mutation.test.ts, tests/core/router-mutation.test.ts, tests/core/approval-tracker-mutation.test.ts, tests/core/plan-propose-mutation.test.ts, tests/core/document-projection-mutation.test.ts, tests/core/merge-flow-mutation.test.ts, docs/handoff/mutation/T-0071.md]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 7 项：处理变异测试在下列文件上的存活变异。清单在工作区 `.dsh-cowork/survivors.json`（文件、行列、算子、指纹）。

`src/core/runtime-view.ts`, `src/core/document.ts`, `src/core/canvas-scene.ts`, `src/core/plan-store.ts`, `src/core/router.ts`, `src/core/approval-tracker.ts`, `src/core/plan-propose.ts`, `src/core/document-projection.ts`, `src/core/merge-flow.ts`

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

- 每个存活变异落在上面四类之一；`docs/handoff/mutation/T-0071.md` 写逐文件的「处理前存活 / 补测试杀死 / 删除 / 等价 / 债务」计数，和等价、债务的逐条表（文件、行、算子、指纹、类别或原因）。
- 逐文件复跑的账本里，剩余 `survived` 与登记的等价、债务条数一致。
- `npm run check` 全绿。

## 交付

2026-12-13 第 1 轮（DSH）：

- 结论：196 个存活变异全部处置完；逐文件计数与 54 条等价、9 条债务的逐条表见 `docs/handoff/mutation/T-0071.md`。
- 逐文件复跑账本（`.dsh-cowork/mutation/`，文件对应关系见结论文档）：剩余 `survived` 63 = 等价 54 + 债务 9。另 `plan-store` 有 1 个、`document` 有 2 个 `timeout`（死循环变异，测试以超时终止），不计入 survived。
- 新增用例：`tests/core/{runtime-view,document,canvas-scene,plan-store,router,approval-tracker,plan-propose,document-projection,merge-flow}-mutation.test.ts`。未改、未删、未跳过已有用例；`tests/rules/` 未动。
- 删除：`src/core/plan-store.ts` 的 `sortIssues` 首元素重复短路（循环从 index 0 重算同一对值），6 个变异随代码删除，行为不变。
- 验收命令：`npm run check` 尾部为 `# tests 865 / # pass 865 / # fail 0 / # cancelled 0 / # skipped 0 / # todo 0`（typecheck 通过）。
- 附带：`npm run handoff -- check` 通过（73 张工单）；`npm run e2e` → `123 passed`（无界面改动，未更新截图基线）。
- diff 摘要：`src/core/` 里本单 9 个文件（只有 `plan-store.ts` 删冗余守卫）；新增 `tests/core/` 9 个测试文件；新增 `docs/handoff/mutation/T-0071.md`。
- 按用户要求未提交 git。协议缺口、对规则用例的异议：无。

## 评审

2026-12-13 Claude 验收通过：全量复跑与登记一致；等价登记另经 T-0074 / T-0075 独立复核，结论以复核报告为准。
