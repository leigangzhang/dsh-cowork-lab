---
id: T-0029
title: 文字锚点与工作项核心实现
from: claude
to: dsh
kind: task
phase: P4
status: open
writeSet: [src/core/text-anchor.ts, src/core/work-item.ts, tests/rules/text-anchor.pending, tests/rules/work-item.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按文件头规则补完两个模块的函数体，删掉对应的 `.pending`，`npm run check` 全绿（430 pass、0 todo）。

- `src/core/text-anchor.ts`：`anchorFromRange`、`relocateAnchor`、`applySuggestion`、`suggestionSegments`。用例 `tests/rules/text-anchor.test.ts`。
- `src/core/work-item.ts`：`projectWorkItems`、`workItemView`、`createWorkItemCommands` 的七条命令。用例 `tests/rules/work-item.test.ts`。工作项模块依赖 text-anchor，先做 text-anchor。
- 写法参照已有命令层：`src/core/plan-store.ts`、`inbox-resolve.ts`（读全日志折叠 → 校验 → 一次 append → 逐条 publish）；严格投影的报错方式参照 `plan-projection.ts` 的 `ProjectionError`。

## 约束

- 不改导出的类型和函数签名、文件头规则、`src/protocol/`、用例期望值。认为用例错了就在交付里写用例名和理由。
- 共用检出：只 `git add` 本单 writeSet 里的路径（删除 `.pending` 用 `git rm`），不要 `git add -A`。

## 交付

## 评审
