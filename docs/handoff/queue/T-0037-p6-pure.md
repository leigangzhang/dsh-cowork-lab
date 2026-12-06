---
id: T-0037
title: P6 核心：图表源码映射与画布场景纯函数
from: claude
to: dsh
kind: task
phase: P6
status: accepted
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

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`4a308f2`）

```
1..591
# tests 591
# suites 0
# pass 568
# fail 0
# cancelled 0
# skipped 0
# todo 23
```

todo 23 全部来自后续工单 T-0038 的两个 `.pending`；本工单的两个 `.pending` 已删除：diagram-map 15 条、canvas-scene 22 条均作为硬门禁通过。

**提交**

- `4a308f2` feat(core): implement diagram source map and canvas scene

**diff 摘要**

- `src/core/diagram-map.ts`：实现 `diagramSourceMap`（flowchart 头识别、按括号/引号外分号切语句、形状定界符与 `&` 节点组、带文字与箭头连线、subgraph 栈配对、sequence 参与者与消息）、`elementsAtLine`、`resolveDiagramElement`（Pele 连线 id 去末尾序号）、`elementDefinitionRange`（UTF-16 下标）。
- `src/core/canvas-scene.ts`：实现 `parseCanvasScene`（类型守卫收窄，软删除、重复 id、appState/files 校验）、`serializeCanvasScene`、`canvasElementLabel`、`checkElementChanges`、`applyElementChanges`（原位修改、追加新增、删除，不改输入）、`mergeCanvasScenes`（按 version 判断改动、结构相等、冲突取 ours 并升 version、theirs→ours 顺序、files 合并）。
- 删除 `tests/rules/diagram-map.pending`、`tests/rules/canvas-scene.pending`；未改导出的类型、签名、规则与用例，未改 `src/protocol/`。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。独立复跑：check 591 / 591（todo 0）；未改协议与用例，没有转型绕过。另用真实 Pele 1.13.0 渲染流程图与时序图，SVG 里节点、分组、连线的 data-id 全部能经 resolveDiagramElement 找回源码元素（时序消息按规则不映射）。
