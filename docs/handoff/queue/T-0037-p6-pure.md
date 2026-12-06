---
id: T-0037
title: P6 核心：图表源码映射与画布场景纯函数
from: claude
to: dsh
kind: task
phase: P6
status: claimed
writeSet: [src/core/diagram-map.ts, src/core/canvas-scene.ts, tests/rules/diagram-map.pending, tests/rules/canvas-scene.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-06
---

## 目标

补两个纯函数模块的函数体，删掉对应 `.pending`，`npm run check` 全绿：

1. `src/core/diagram-map.ts`：`diagramSourceMap`、`elementsAtLine`、`resolveDiagramElement`、`elementDefinitionRange`。规则在文件头（含 Pele 探针结论），用例 `tests/rules/diagram-map.test.ts`（15 条）。要点：先试带文字的连线再试箭头；解析不完的语句整条跳过；ID 用 `/[\p{L}\p{N}_]+/u`。
2. `src/core/canvas-scene.ts`：`parseCanvasScene`、`serializeCanvasScene`、`canvasElementLabel`、`checkElementChanges`、`applyElementChanges`、`mergeCanvasScenes`。规则在文件头，用例 `tests/rules/canvas-scene.test.ts`。

做完这张接着做 T-0038（依赖本工单）。

## 约束

- 不改导出的类型、签名、规则与用例；不改 `src/protocol/`。协议或用例不对：写进「交付」的异议，或开 protocol-gap，停在那里。
- 不用 `as any`、`unknown` 转型绕类型；解析 JSON 时用类型守卫把 `unknown` 收窄成 `JsonValue` / `CanvasElement`。
- 共用检出：只 `git add` writeSet 里的路径和本工单文件；提交推到 main。

## 交付

## 评审
