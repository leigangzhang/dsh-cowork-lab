---
id: T-0070
title: 处理存活变异 第 1 组（194 个）
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/diagram-map.ts, src/core/session-inspect.ts, src/core/plan-observe.ts, src/core/interjection.ts, src/core/studio-export.ts, src/core/scheduler.ts, src/core/watchdog.ts, src/core/text-anchor.ts, src/core/markdown-tools.ts, src/core/replan.ts, tests/core/diagram-map-mutation.test.ts, tests/core/session-inspect-mutation.test.ts, tests/core/plan-observe-mutation.test.ts, tests/core/interjection-mutation.test.ts, tests/core/studio-export-mutation.test.ts, tests/core/scheduler-mutation.test.ts, tests/core/watchdog-mutation.test.ts, tests/core/text-anchor-mutation.test.ts, tests/core/markdown-tools-mutation.test.ts, tests/core/replan-mutation.test.ts, docs/handoff/mutation/T-0070.md]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 7 项：处理变异测试在下列文件上的存活变异。清单在工作区 `.dsh-cowork/survivors.json`（文件、行列、算子、指纹）。

`src/core/diagram-map.ts`, `src/core/session-inspect.ts`, `src/core/plan-observe.ts`, `src/core/interjection.ts`, `src/core/studio-export.ts`, `src/core/scheduler.ts`, `src/core/watchdog.ts`, `src/core/text-anchor.ts`, `src/core/markdown-tools.ts`, `src/core/replan.ts`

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

- 每个存活变异落在上面四类之一；`docs/handoff/mutation/T-0070.md` 写逐文件的「处理前存活 / 补测试杀死 / 删除 / 等价 / 债务」计数，和等价、债务的逐条表（文件、行、算子、指纹、类别或原因）。
- 逐文件复跑的账本里，剩余 `survived` 与登记的等价、债务条数一致。
- `npm run check` 全绿。

## 交付

### 2026-12-13 第 1 轮

- 结果：194 个存活变异全部处置 —— 补测试杀死 134、删除死代码 0、登记等价 60、登记债务 0。逐文件计数和逐条等价表见 `docs/handoff/mutation/T-0070.md`。
- 复跑账本（并发 2，未提高）：
  - `.dsh-cowork/mutation/2026-12-13T09-23-39Z.json`：scheduler / watchdog / text-anchor / diagram-map / session-inspect，survived 39；
  - `.dsh-cowork/mutation/2026-12-13T09-39-51Z.json`：studio-export / plan-observe / interjection / markdown-tools / replan，survived 21。
  - 剩余 survived 60 = 等价 60 + 债务 0。账本另有 12 个 timeout，均不在 `survivors.json` 中（变异体令测试进程不终止），运行器不计为 survived。
- 新增 `tests/core/<模块>-mutation.test.ts` 10 个文件、共 100 条用例；未改、未删、未跳过已有用例，未改 `src/core/`。
- `npm run check`：typecheck 通过；`tests 880 / pass 880 / fail 0 / todo 0`，退出码 0。
- 未提交 git。

## 评审

2026-12-13 Claude 验收通过：全量复跑与登记一致；等价登记另经 T-0074 / T-0075 独立复核，结论以复核报告为准。
