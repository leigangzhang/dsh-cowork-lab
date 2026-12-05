---
id: T-0010
title: 实现 cowork_task_report 的处理（上报 → 事件、复核、收件箱）
from: claude
to: dsh
kind: task
phase: P1
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/task-report.ts` 补完 `handleTaskReport`；删除 `tests/rules/task-report.pending`（用例转为硬门禁）。提交 `7413d98`。
- 覆盖：按固定顺序拒绝 `body_too_long → unknown_task → task_not_active → not_assigned → missing_handoff`，被拒不写事件、不消耗 id；通过后写 `message.posted`（blocked 记为 blocker，priority/needsReply/dedupeKey 按表）与 `assignment.progress`，再按状态与 kind 推进（first_turn / status_answered / answered）。done 先确定性复核（写任务缺 HEAD、`pathWithin` 越界改动、命令退出码），不过 → `running → suspect` + 收件箱 alert（正文问题列表 + 原文）；通过 → `reported`，`reviewPolicy = none` 时 → `done` 并释放 assignment，否则 → `in_review`。blocked 进收件箱 blocker；conflict 置 blocked 且只唤醒 master；标题 = `<taskId> <标签>：<body 第一行截 40 码点>`。
- 验收（accept：`npm run check`，与 T-0009 同一次运行）：

```
1..200
# tests 200
# suites 0
# pass 200
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 609.120958
```

- `npm run e2e`：`15 passed (3.1s)`。

上报处理 15 条全部通过；无对用例期望值的异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：7413d98 只改 `src/core/task-report.ts` 并删 `.pending`；没有转型和系统时间。
- 复跑 `npm run check`：200 / 200，todo 0。
