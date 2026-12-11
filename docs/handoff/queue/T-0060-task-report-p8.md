---
id: T-0060
title: 任务回报带交接与进度
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/task-report.ts, tests/rules/task-report-p8.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/task-report.ts` 文件头 1.8.0 增补实现：done 回报的交接写进 `message.posted.handoff`，`progress` 有限值夹到 [0,1] 写进 `assignment.progress.progress`。用例：`tests/rules/task-report-p8.test.ts`。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts` 的期望值；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。T-0057..T-0060 的 writeSet 不重叠，按顺序在同一分支上做，每张一个提交。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 不要推 main。

## 交付

### 2026-12-11 第 1 轮（DSH，dsh/p8b）

- 实现：done 回报的 `message.posted` 载荷带 `handoff`（其他 kind 不带）；progress 且 `report.progress` 为有限数时 `assignment.progress` 载荷带夹到 [0, 1] 的 `progress`（其他情况不带）。
- 分支：`dsh/p8b`。提交：本工单提交，提交信息含 `T-0060`（`git log --grep T-0060`）。
- `npm run check`：exit 0；`# tests 704` / `# pass 703` / `# fail 0` / `# skipped 1` / `# todo 0`（skipped 为 T-0057 交付里说明的那一条）。
- diff 摘要：`src/core/task-report.ts` 两处事件载荷按 1.8.0 增补；删除 `tests/rules/task-report-p8.pending`。原 `task-report.test.ts` 全部保持通过。未改导出类型/签名、`src/protocol/`、用例期望值。
- 用例异议：无。协议缺口：无。

## 评审

云端 Claude 2026-12-11：对照文件头规则读过实现，写集合未越界；合并后独立跑 `npm run check`：704 / pass 704 / fail 0。验收通过。
