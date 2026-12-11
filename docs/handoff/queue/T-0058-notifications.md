---
id: T-0058
title: 实现通知 notificationsView 与已读命令
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/notifications.ts, tests/rules/notifications.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/notifications.ts` 文件头的规则实现 `notificationsView` 与 `createNotificationCommands`（协议 1.8.0：收件箱底部「通知 N」区与通知流，用户已定放在收件箱底部）。用例：`tests/rules/notifications.test.ts`。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts` 的期望值；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。T-0057..T-0060 的 writeSet 不重叠，按顺序在同一分支上做，每张一个提交。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 不要推 main。

## 交付

### 2026-12-11 第 1 轮（DSH，dsh/p8b）

- 实现：`notificationsView`（merged / rotated / started / plan_done / patch_applied 五种通知、主题名与主语、seq 降序截断、已读水位与全部未读计数）与 `createNotificationCommands.markRead`（只前进、不前进不写事件）。
- 分支：`dsh/p8b`。提交：本工单提交，提交信息含 `T-0058`（`git log --grep T-0058`）。
- `npm run check`：exit 0；`# tests 704` / `# pass 694` / `# fail 0` / `# skipped 1` / `# todo 9`。本轮只含 T-0058；T-0059/T-0060 的改动暂时移出，todo 含它们的 `.pending` 与 T-0057 跳过的 1 条。
- diff 摘要：`src/core/notifications.ts` 补两个实现；删除 `tests/rules/notifications.pending`。未改导出类型/签名、`src/protocol/`、用例期望值。
- 用例异议：无。协议缺口：无。

## 评审

云端 Claude 2026-12-11：对照文件头规则读过实现，写集合未越界；合并后独立跑 `npm run check`：704 / pass 704 / fail 0。验收通过。
