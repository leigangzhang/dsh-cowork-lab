---
id: T-0043
title: P6 补充核心：工作室条目、工作项阶段与确认、活动流
from: claude
to: dsh
kind: task
phase: P6
status: claimed
writeSet: [src/core/studio.ts, src/core/activity.ts, src/core/work-item.ts, tests/rules/studio.pending, tests/rules/activity.pending, tests/rules/work-item-confirm.pending, tests/core/]
accept: [npm run check]
dependsOn: []
created: 2026-12-06
---

## 目标

用户按设计稿（`docs/design/p6/`）改了布局：左侧主区 Cowork 标签放 Artifact 工作室，右侧 Cowork 面板「工作项」标签是按阶段分组的列表，「活动」标签是活动流。协议已加（`src/protocol/studio.ts`、`panel.ts` 的 ActivityEntry 与新接口、`workitem.confirmed`），本工单补三个模块的核心实现：

1. `src/core/studio.ts`：`workItemStage`、`projectStudioAssets`、`createStudioCommands`、`studioEntries`。规则在文件头，用例 `tests/rules/studio.test.ts`。
2. `src/core/work-item.ts` 第五条：`workitem.confirmed` 的折叠（`confirmations`，严格：工作项存在、revision 等于当前）与 `confirm` 命令（unknown_item → stale_revision → no_change）。用例 `tests/rules/work-item-confirm.test.ts`。
3. `src/core/activity.ts`：`activityEntries`，映射表在文件头，用例 `tests/rules/activity.test.ts`。

做完删掉三个 `.pending`，`npm run check` 全绿、todo 0。

## 约束

- 不改导出的类型和函数签名，不改期望值；认为用例错了写在交付里。
- 协议不够用就停，写 protocol-gap。

## 交付

## 评审
