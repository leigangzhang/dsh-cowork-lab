---
id: T-0055
title: 实现计划时间线与截止时间
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [src/core/plan-timeline.ts, src/core/plan-store.ts, tests/rules/plan-timeline.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/plan-timeline.ts` 文件头的规则实现：`latestSessionObservations`、`sessionObservedPayloads`、`createSessionObserver`、`planTimeline`（区间、轮换、token 桶、按主题时间线）、`createDeadlineCommand`；以及 `plan-store.ts` 第 2 步新加的一句（草稿 deadline 带进计划）。用例：`tests/rules/plan-timeline.test.ts`。`plan-store` 已有用例不能变红。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts` 的期望值；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。三张工单（T-0054..T-0056）并行，writeSet 不重叠。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 在分支 `dsh/<工单号>` 上做，推到远程，交付里写分支名与提交号；不要推 main。

## 交付

## 评审
