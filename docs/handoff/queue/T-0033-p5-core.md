---
id: T-0033
title: P5 核心：补丁计算、补丁入库、合并许可
from: claude
to: dsh
kind: task
phase: P5
status: claimed
writeSet: [src/core/plan-patch.ts, src/core/plan-submit.ts, src/core/merge-permit.ts, tests/rules/plan-patch.pending, tests/rules/plan-submit.pending, tests/rules/merge-permit.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按规则用例补三个模块的函数体，删掉对应的 `.pending`，`npm run check` 全绿（todo 0）。规则正文在各文件头，**以用例为准**。

1. `src/core/plan-patch.ts` 的 `planPatch`（35 条用例，`tests/rules/plan-patch.test.ts`）：补丁作用在计划上 → 问题清单 + 补丁后结果 + 是否需要批准。复用 `validatePlanDraft`、`taskPredecessors`、`pathWithin` 等已有函数，问题排序用文件里的 `PATCH_ISSUE_ORDER`。
2. `src/core/plan-submit.ts` 的 `patchInput`、`createPatchCommands`（submitPatch / resolveProposal）、`handlePlanSubmit`（13 条用例，`tests/rules/plan-submit.test.ts`）：读快照 → planPatch → 写事件。先做 1。
3. `src/core/merge-permit.ts` 的 `mergePermit`（16 条用例，`tests/rules/merge-permit.test.ts`）：独立，可以先做。

建议顺序 3 → 1 → 2，每做完一个删它的 `.pending` 并跑一次 check。

## 约束

- 不改导出的类型、函数签名和文件头的规则；不改 `src/protocol/`、`tests/rules/*.test.ts`。
- 认为某条用例期望值错了：在「交付」里写用例名和理由，停下等 Claude，不要绕过。
- 协议不够用：写 protocol-gap，不要另定义同义类型、不要 `as any` / `unknown` 转型。
- 共用检出：只 `git add` 本单 writeSet 里的路径和本工单文件，不要 `git add -A`；提交推到 main。

## 交付

## 评审
