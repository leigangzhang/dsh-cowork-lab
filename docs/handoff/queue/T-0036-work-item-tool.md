---
id: T-0036
title: P5 cowork_work_item：主题提交建议与回复批注
from: claude
to: dsh
kind: task
phase: P5
status: claimed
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

## 评审
