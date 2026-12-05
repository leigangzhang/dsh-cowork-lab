---
id: T-0001
title: 实现调度器 scheduleRound
from: claude
to: dsh
kind: task
phase: P0
status: accepted
writeSet: [src/core/scheduler.ts, tests/rules/scheduler.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/scheduler.ts` 的 `scheduleRound`，让 `tests/rules/scheduler.test.ts` 的 43 条用例全部通过，然后删掉 `tests/rules/scheduler.pending`。

## 约束

- 规则以用例为准，规则正文在 `src/core/scheduler.ts` 文件头。
- 不改导出的类型和签名，不改用例和期望值；需要的辅助函数写在 scheduler.ts 里，或复用 `src/core/paths.ts`。
- 纯函数：不读时钟（用 `input.now`），不修改输入，输出顺序确定。
- 觉得某条用例错了：在「交付」写用例名和理由，不要改。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/scheduler.ts` 补完 `scheduleRound`；删除 `tests/rules/scheduler.pending`（调度器用例转为硬门禁）。提交 `dd84b82`。
- 覆盖：active 计划过滤、任务依赖与 Feature 依赖、pending 晋升（禁开时段也照常晋升）、gate_pending、blackout（按 `utcOffsetMinutes` 换算本地时间、左闭右开、可跨午夜）、关键路径（任务依赖 + Feature 依赖）、feature_serial / path_locked / no_slot，promotions 与 skipped 按 taskId 升序。
- 验收（accept：`npm run check`）：

```
1..94
# tests 94
# suites 0
# pass 94
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 199.662208
```

调度器 43 条（41 条表格 + 2 条形状）全部通过；对用例期望值无异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：dd84b82 只改 `src/core/scheduler.ts` 并删 `tests/rules/scheduler.pending`；用例、协议、端口都没动。
- 复跑 `npm run check`：94 / 94 通过，todo 0。
- 实现读过：纯函数、不读时钟、输出顺序确定，关键路径对环有防护，质量够迁回 dsh-cowork。
- 一处小清理，不阻塞：文件内的 `ACTIVE_TASK_STATUSES` 与协议的 `TASK_ACTIVE_STATUSES` 重复，下次动这个文件时改为从协议导入。
