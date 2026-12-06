---
id: T-0036
title: P5 cowork_work_item：主题提交建议与回复批注
from: claude
to: dsh
kind: task
phase: P5
status: accepted
writeSet: [src/core/work-item-tool.ts, tests/rules/work-item-tool.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-06
---

## 目标

按 `tests/rules/work-item-tool.test.ts`（6 条）补 `src/core/work-item-tool.ts` 的 `handleWorkItemTool`，删 `tests/rules/work-item-tool.pending`，`npm run check` 全绿（todo 0）。写入全部经已有的 `WorkItemCommands.propose / reply`，本模块只做门禁、权限（文件头第 1 条）和结果汇总。

## 约束

- 不改导出的类型、签名、规则与用例；不改 `src/protocol/`、`src/core/work-item.ts`。协议不够用写 protocol-gap。
- 共用检出：只 `git add` writeSet 里的路径和本工单文件；提交推到 main。

## 交付

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`f6e0e8a`）

```
1..531
# tests 531
# suites 0
# pass 531
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

**npm run e2e**（核心改动，顺手复跑）

```
  125 passed (10.0s)
```

**提交**

- `f6e0e8a` feat(core): implement cowork_work_item tool

**diff 摘要**

- `src/core/work-item-tool.ts`：实现 `handleWorkItemTool`——`TOOL_ACCESS.cowork_work_item` 门禁；`mayEdit` 两条权限（任务所属 Feature 的 topicId 匹配，或工作项上有批注的 `askedSessionId` 匹配本会话）；suggest 的顺序检查（unknown_item → not_permitted → 空列表 → too_many）与逐条 `propose`（`WorkItemError` 只透出 `WORK_ITEM_TOOL_ERRORS` 内的 code，其余原样抛）；reply 的 unknown_thread / not_permitted / `reply` 结果；600 字符摘要截断。
- 删除 `tests/rules/work-item-tool.pending`；未改导出的类型、签名、规则与用例，未改 `src/protocol/` 和 `src/core/work-item.ts`。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。独立复跑：check 531 / 531（todo 0），e2e 125 全过；未改协议与用例，没有转型绕过。

