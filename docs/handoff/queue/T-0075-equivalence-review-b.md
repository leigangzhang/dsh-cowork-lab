---
id: T-0075
title: 复核等价变异与测试债务 B
from: claude
to: dsh
kind: task
phase: P8
status: accepted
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

### 2026-12-13 第 1 轮（DSH）

**结论**：146 条逐条复核完。维持 129，推翻并写了用例 15，改判 2（同一指纹覆盖了不等价的第二站点）。

- 全部结论、每条维持的依据、改判说明见 `docs/handoff/mutation/review-b.md`。
- 新增用例（不改已有用例）：
  - `tests/core/plan-timeline-review.test.ts`（4 条）
  - `tests/core/reconcile-review.test.ts`（1 条）
  - `tests/core/plan-patch-review.test.ts`（3 条）
  - `tests/core/plan-submit-review.test.ts`（2 条）
  - `tests/core/project-memory-review.test.ts`（4 条）
- 改判 2 条：
  - `plan-timeline.ts:529` 的 `d585e4fd53aecece` 同时匹配 292：529 站点等价，但 292 的 `isWithinWindow` 用 `time < end`，NaN 会让审批/空闲区间全部消失；应用在 292 时新用例失败。
  - `plan-patch.ts:173:50` 的 `82359ee8aa4671f8` 同时匹配 171/173/182：173 的类型不匹配分支不可达，但 171 的原始值 guard 和 182 的键数比较都可达；翻成 true 后 `deepEqual` 对不同的字符串/数字或不同键数的对象返回 true，`updateContract` 不再标记变化。171 与 182 各有一条新用例失败。

**验证**

`npm run check` 尾部：

```
1..1137
# tests 1137
# suites 0
# pass 1137
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

`npm run handoff -- check`：

```
✓ 75 张工单，格式与写集合检查通过
```

逐条变异验证：对每个被推翻的登记，手工用运行器算出该站点的替换文本、临时写入 `src/`，只跑对应的 review 测试并确认失败，然后把复核前保存的原字节写回。`plan-timeline.ts:292:17`、`plan-patch.ts:171:104` 与 `182:53` 是对应指纹下的第二站点；同指纹的登记站点（529:15、173:50）应用后测试全过，证明按指纹登记的等价不成立。每次还原后 `git status --porcelain src/` 为空，结束时 `src/` 与复核前逐字节一致。

**diff 摘要**

- 新增 `docs/handoff/mutation/review-b.md`：146 条逐条结论、改判说明、变异验证记录、未改代码的输入校验问题。
- 新增 5 个 `tests/core/*-review.test.ts`，只加行为用例，未改已有用例、`tests/rules/`、导出签名或源码。
- `git status --porcelain` 只有上述 6 个新文件与本工单；未提交 git（按工单约束）。

**遗留风险 / 未核实**

- `plan-submit.ts` 两条推翻依赖 `PatchCommands` 是导出的结构接口、`SubmitPatchResult` 不是判别联合；若之后把类型收紧为判别联合，这两条登记可重新按等价处理。
- `project-memory.ts` 四条推翻依赖 `watchdog.signal.payload.key` 只是 `string`、协议不强制 watchdog 的 key 格式；若在事件入口校验 key 格式，这四条可重新评估。
- `plan-timeline.ts:470` 的 guard 只在 `bucketMinutes` 为正时冗余；NaN/0/负数没有输入校验（0 和负数还会让桶循环不终止）。本单未据此改判，建议后续在入口校验正数。
- `generated-docs.ts:236` 的登记理由把第一层循环的 guard 行号写成 L242，实际是 L238；结论仍成立，属文档文字问题。

## 评审

2026-12-13 Claude 验收通过。
