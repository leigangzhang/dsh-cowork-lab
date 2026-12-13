---
id: T-0075
title: 复核等价变异与测试债务 B
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [tests/core/activity-review.test.ts, tests/core/bus-review.test.ts, tests/core/dispatch-round-review.test.ts, tests/core/document-tool-review.test.ts, tests/core/generated-docs-review.test.ts, tests/core/inbox-resolve-review.test.ts, tests/core/notifications-review.test.ts, tests/core/orchestrator-review.test.ts, tests/core/plan-patch-review.test.ts, tests/core/plan-projection-review.test.ts, tests/core/plan-submit-review.test.ts, tests/core/plan-timeline-review.test.ts, tests/core/plan-tool-review.test.ts, tests/core/plan-validate-review.test.ts, tests/core/policy-check-review.test.ts, tests/core/project-memory-review.test.ts, tests/core/reconcile-review.test.ts, tests/core/run-params-review.test.ts, tests/core/studio-review.test.ts, tests/core/task-state-review.test.ts, docs/handoff/mutation/review-b.md]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

`docs/handoff/mutation/T-0072.md`、`docs/handoff/mutation/T-0073.md` 里登记的等价变异和测试债务由别的会话写成。你是独立评审者，任务是**推翻它们**：逐条手工想象应用该变异，找能让行为不同的输入。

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

- `docs/handoff/mutation/review-b.md`：逐条结论（维持 / 推翻并写了用例 / 改判），每条维持写一句你验证过的依据；末尾给各类计数。
- `npm run check` 全绿。

## 交付

## 评审
