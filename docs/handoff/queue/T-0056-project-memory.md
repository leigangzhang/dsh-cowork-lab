---
id: T-0056
title: 实现项目记忆视图与命令
from: claude
to: claude
kind: task
phase: P8
status: delivered
writeSet: [src/core/project-memory.ts, src/core/interjection.ts, src/core/plan-tool.ts, tests/rules/project-memory.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/project-memory.ts` 文件头的规则实现 `projectMemoryView`（规则来源 / 送达 / 违反、约定、所有权、计划摘要）与 `createMemoryCommands`；第三条：`handleCoworkPlan` 把 `caller.sessionId` 传给 `interject`，`interjection.ts` 给了 sessionId 才写进 `Interjection`。用例：`tests/rules/project-memory.test.ts`。`interjection`、`plan-tool` 已有用例不能变红。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts` 的期望值；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。三张工单（T-0054..T-0056）并行，writeSet 不重叠。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 在分支 `dsh/<工单号>` 上做，推到远程，交付里写分支名与提交号；不要推 main。

## 交付

2026-12-11 第 1 轮（Claude 云端代做）：DSH 的 worktree 会话在沙箱里写不了共享 `.git`（fetch / commit 被拒），本单改由 Claude 在云端实现，T-0054、T-0055 仍由 DSH 在 lab 主检出做。

- `src/core/project-memory.ts`：projectMemoryView（规则来源 / 送达 / 违反、约定折叠、所有权、计划摘要）与 createMemoryCommands；
- `src/core/interjection.ts`：给了 sessionId 才写进 Interjection；`src/core/plan-tool.ts`：interject 传 caller.sessionId；
- 删 `tests/rules/project-memory.pending`。
- `npm run check`：tests 684，pass 670，fail 0，todo 14（剩 runtime-view、plan-timeline）。

## 评审
