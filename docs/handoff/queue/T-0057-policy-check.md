---
id: T-0057
title: 实现规则检查 policyViolations 与 createPolicyChecker
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [src/core/policy-check.ts, tests/rules/policy-check.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/policy-check.ts` 文件头的规则实现 `policyViolations` 与 `createPolicyChecker`（协议 1.8.0 的 `PolicyCheck` 与 `policy_violation` 信号，项目记忆的「违反 N 次」靠它计数）。用例：`tests/rules/policy-check.test.ts`。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts` 的期望值；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。T-0057..T-0060 的 writeSet 不重叠，按顺序在同一分支上做，每张一个提交。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 不要推 main。

## 交付

## 评审
