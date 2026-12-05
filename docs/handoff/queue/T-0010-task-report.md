---
id: T-0010
title: 实现 cowork_task_report 的处理（上报 → 事件、复核、收件箱）
from: claude
to: dsh
kind: task
phase: P1
status: claimed
writeSet: [src/core/task-report.ts, tests/rules/task-report.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/task-report.ts` 的 `handleTaskReport`，让 `tests/rules/task-report.test.ts` 的 15 条用例全部通过，然后删掉 `tests/rules/task-report.pending`。

## 约束

- 规则以用例为准，正文在文件头。纯函数：不碰端口、不读系统时间。
- 拒绝时抛 `TaskReportError`（`src/core/errors.ts`），检查顺序按文件头；被拒时不调用 `newMsgId` / `newInboxItemId`。
- 越界判断用 `pathWithin`（`src/core/paths.ts`），状态转换要符合 `TASK_TRANSITIONS`（用例里有投影能折叠的保证）。
- 标题截断按码点（`Array.from`），不是 UTF-16 长度。
- 不改导出的类型和签名，不改用例；觉得用例错了在「交付」写出来。
- 与 T-0009 并行，写集合不相交。

## 交付

## 评审
