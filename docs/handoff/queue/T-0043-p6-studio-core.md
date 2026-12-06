---
id: T-0043
title: P6 补充核心：工作室条目、工作项阶段与确认、活动流
from: claude
to: dsh
kind: task
phase: P6
status: accepted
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

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`e82aa85`，typecheck 核心 + 前端后跑全部测试）

```
1..616
# tests 616
# suites 0
# pass 616
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

三个 `.pending` 已删除：studio 19 条、activity 3 条、work-item-confirm 3 条，共 25 条从 todo 转为硬门禁并全部通过。

**提交**

- `e82aa85` feat(core): implement studio entries, activity feed, and work item confirmation

**diff 摘要**

- `src/core/studio.ts`：实现 `workItemStage`（按文件头六条顺序判定，确认过当前版本 / 任务取消优先 done，open 建议次之，未解决且最后一条非用户评论转 feedback，报审类任务转 confirm）；`projectStudioAssets` 严格折叠 `studio.asset_added` / `asset_removed`，其余事件只推进 seq，序号不递增、重复添加、删除不存在均抛 `ProjectionError`；`createStudioCommands`（trim 后 empty_field、link 前缀 invalid_link、同 location duplicate、未知资料 unknown_asset，一次 append 并逐条 publish）；`studioEntries`（工作项 / 重规划报告 / 资料三类条目，阶段名、重规划标题截 40 码点、file 扩展名细分、契约输入 refs 去 cancelled 并升序，at 降序 + entryId 升序）。
- `src/core/activity.ts`：实现 `activityEntries`，按文件头映射表生成计划、规则、主题、合并、资料五类条目（actor 名、补充说明、40 码点截断、收件箱 / 工作项 / 资料 / 计划 target），表外事件不生成，按 seq 降序。
- `src/core/work-item.ts`：`projectWorkItems` 增加 `workitem.confirmed` 折叠（工作项必须存在、revision 必须等于当前，记入 `confirmations`）；实现 `confirm` 命令（unknown_item → stale_revision → no_change，写事件 actor 'user'）。
- 删除 `tests/rules/studio.pending`、`tests/rules/activity.pending`、`tests/rules/work-item-confirm.pending`；未改导出类型与函数签名、未改期望值、未改 `src/protocol/`。纯核心改动，无界面与截图基线变化，按工单 accept 只跑 `npm run check`。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。复跑 check 616 / 616、todo 0；diff 只在 writeSet 内（三个核心文件、删三个 .pending），协议和用例没动。
