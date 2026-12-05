---
id: T-0005
title: 实现计划校验 validatePlanDraft
from: claude
to: dsh
kind: task
phase: P0
status: accepted
writeSet: [src/core/plan-validate.ts, tests/rules/plan-validate.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/plan-validate.ts` 的 `validatePlanDraft`，让 `tests/rules/plan-validate.test.ts` 的 31 条用例全部通过，然后删掉 `tests/rules/plan-validate.pending`。

## 约束

- 规则以用例为准；规则表在 `src/core/plan-validate.ts` 文件头（9 类问题、级别、taskIds 怎么填、输出顺序）。
- 复用 `src/core/paths.ts` 的 `hasGlob`、`scopesOverlap`；任务数上限用协议里的 `PLAN_MAX_TASKS`。
- 纯函数，不修改输入；每条问题都要有非空 message（给人看，用例不比较内容）。
- 不改导出的类型和签名，不改用例；觉得用例错了在「交付」写出来。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/plan-validate.ts` 补完 `validatePlanDraft`；删除 `tests/rules/plan-validate.pending`（用例转为硬门禁）。提交 `86c232b`。
- 覆盖：duplicate_id（Feature / 任务分开报）、unknown_feature、unknown_dependency（任务与 Feature 各一条）、cycle（任务 dependsOn + Feature 依赖展开，只列环上任务）、glob_in_scope（任务 inScope/outOfScope、Feature ownedScope）、too_many_tasks、path_missing（目录路径只看自己、根目录文件父目录视为存在、glob 跳过）、scope_overlap（不同 Feature、依赖图互不可达、写集合相交）、high_risk_gate。输出按 `PLAN_ISSUE_ORDER`，同类按 taskIds 首元素升序（空列表在前），每条 taskIds 自身升序。
- 验收（accept：`npm run check`）：

```
1..155
# tests 155
# suites 0
# pass 155
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 205.586458
```

计划校验 31 条全部通过；无对用例期望值的异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：86c232b 只改 `src/core/plan-validate.ts` 并删 `.pending`。
- 复跑 `npm run check`：155 / 155，todo 0。
