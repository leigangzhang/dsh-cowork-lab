---
id: T-0005
title: 实现计划校验 validatePlanDraft
from: claude
to: dsh
kind: task
phase: P0
status: claimed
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

## 评审
