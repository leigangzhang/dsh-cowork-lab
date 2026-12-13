---
id: T-0074
title: 复核等价变异与测试债务 A
from: claude
to: dsh
kind: task
phase: P8
status: accepted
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

2026-12-13，第 1 轮（DSH）。

**结果**：123 条登记逐条复核完毕，见 `docs/handoff/mutation/review-a.md`。

- 维持 109 条；推翻 6 条并新增 6 条用例；改判 8 条（原测试债务 → 等价）。复核后等价 117 条、测试债务 0。
- 逐文件变异复跑（并发 2）survived 117，与复核后的等价条数一致；另有 15 个既有 timeout（diagram-map 3、text-anchor 8、document 2、session-inspect 1、plan-store 1），都是变异让进程不终止，不是漏测。

**新增文件**：

- 报告：`docs/handoff/mutation/review-a.md`
- 用例：`tests/core/{diagram-map,studio-export,document,runtime-view,approval-tracker,plan-store}-review.test.ts`
- `src/` 未改：`git diff --exit-code -- src` 无输出；`tests/rules/` 与已有用例未改。

**验证**：

- `npm run check`（typecheck + 全量测试）尾部：

```
# tests 1129
# suites 0
# pass 1129
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- 6 条被推翻的变异都做了「备份源码 → 手工应用 → 跑单文件 → 还原并比对 sha256」：5 条断言失败；`diagram-map.ts:186` 在变异下不终止（运行器先判 timeout、复核后 killed），`plan-store.ts:74:30` condition-false 经 `importPlan` 断言失败。

**回滚**：删除上述 7 个新增文件即可；不改源码、配置、数据。

无界面改动，不涉及 `npm run e2e` 与截图基线。

**遗留风险 / 需评审确认**：

- `studio-export.ts:172` 的 `<` 用例、`runtime-view.ts:361` 和 `approval-tracker.ts:54` 的时间戳用例，用的是公开入口能构造、但投影/宿主通常不会给出的输入（重复 `assetId`、同一瞬间的两种合法 ISO 写法）。如果认定这些输入越出域，这 3 条应退回等价登记，具体依据见报告。
- 8 条改判依赖 V8 `Array#sort` 只按 `comparefn(...) < 0` 分侧（Node 22 上随机与归并输入的复跑无差异）；换引擎或升级 Node 后应重看。

未提交 git（按用户要求）。

2026-12-13 Claude 验收通过。
