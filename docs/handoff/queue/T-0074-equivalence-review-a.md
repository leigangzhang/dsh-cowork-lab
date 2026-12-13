---
id: T-0074
title: 复核等价变异与测试债务 A
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [tests/core/approval-tracker-review.test.ts, tests/core/canvas-scene-review.test.ts, tests/core/diagram-map-review.test.ts, tests/core/document-review.test.ts, tests/core/document-projection-review.test.ts, tests/core/interjection-review.test.ts, tests/core/markdown-tools-review.test.ts, tests/core/merge-flow-review.test.ts, tests/core/plan-observe-review.test.ts, tests/core/plan-propose-review.test.ts, tests/core/plan-store-review.test.ts, tests/core/replan-review.test.ts, tests/core/router-review.test.ts, tests/core/runtime-view-review.test.ts, tests/core/scheduler-review.test.ts, tests/core/session-inspect-review.test.ts, tests/core/studio-export-review.test.ts, tests/core/text-anchor-review.test.ts, tests/core/watchdog-review.test.ts, docs/handoff/mutation/review-a.md]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

`docs/handoff/mutation/T-0070.md`、`docs/handoff/mutation/T-0071.md` 里登记的等价变异和测试债务由别的会话写成。你是独立评审者，任务是**推翻它们**：逐条手工想象应用该变异，找能让行为不同的输入。

判定标准（dsh-cowork tests/mutation.md）：等价指对任何输入都不改变可观察行为。「调用方现在不会这么传」只有在类型或不变量证明传不了时才算；「难构造」「只影响文案、顺序、日志」「比较器没导出」都不算等价，也通常不构成债务（公开入口能走到就写用例）。

## 做法

- 能构造出区分输入的：在 `tests/core/<模块名>-review.test.ts` 写用例，手工应用变异确认它失败再还原源码。
- 复跑单文件（运行器只读，并发 2）：

```bash
DSH_MUTATION_CACHE="$PWD/.dsh-cowork/cache" node /Users/ray/Workspace/dsh-cowork/.dsh-cowork/claude-wt/v06-x/scripts/evidence/mutation.mjs --root "$PWD" --files 'src/core/<文件>.ts' --tests 'tests/**/*.test.ts' --concurrency 2
```

## 约束

- 结束时 `src/` 与改动前逐字节一致；不改已有用例；`tests/rules/` 不动；不提交 git。
- 发现实现与源码文件头规则不符时写明，不改代码。

## 验收

- `docs/handoff/mutation/review-a.md`：逐条结论（维持 / 推翻并写了用例 / 改判），每条维持写一句你验证过的依据；末尾给各类计数。
- `npm run check` 全绿。

## 交付

## 评审
