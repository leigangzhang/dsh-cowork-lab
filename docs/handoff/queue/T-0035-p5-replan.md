---
id: T-0035
title: P5 重规划：简报、cowork_plan replan、补丁通知
from: claude
to: dsh
kind: task
phase: P5
status: claimed
writeSet: [src/core/replan.ts, tests/rules/replan.pending, web/src/panel/live.ts, tests/core/live-patch.test.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0033, T-0034]
created: 2026-12-05
---

## 目标

1. 按 `tests/rules/replan.test.ts`（6 条）补 `src/core/replan.ts` 的 `replanBrief`、`replanAction`、`patchNotices`，删 `tests/rules/replan.pending`。`handleCoworkPlan` 已把 `replan` 接到 `replanAction`。
2. live 核心接上通知：`submitPatch` 直接应用、或 `resolveInbox(apply_patch)` 应用后，用 `patchNotices` 给有会话的被取消任务 steer 投递（照 inbox-resolve 里 cancel 的投递方式，投递失败吞掉）。在 T-0034 的单测文件里加一条覆盖（这一单可以改 `tests/core/live-patch.test.ts`，把它算进本单交付说明）。

## 约束

- 不改导出的类型、签名、规则与用例；协议不够用写 protocol-gap。现有截图基线不能变。
- 共用检出：只 `git add` writeSet 里的路径和本工单文件；提交推到 main。

## 交付

## 评审
