---
id: T-0038
title: P6 核心：工作项的图表与画布、cowork_work_item suggest_elements
from: claude
to: dsh
kind: task
phase: P6
status: accepted
writeSet: [src/core/work-item.ts, src/core/work-item-tool.ts, tests/rules/work-item-canvas.pending, tests/rules/work-item-tool-elements.pending]
accept: [npm run check, npm run e2e]
dependsOn: [T-0037]
created: 2026-12-06
---

## 目标

1. `src/core/work-item.ts`：按文件头第四条（P6）补投影与命令——`suggestion.elements_proposed` 折叠、`suggestion.resolved` 两种建议共用、`workitem.revised` 按种类重定位（画布按元素）、`addAnnotation / propose / revise` 的 wrong_kind、`addElementAnnotation`、`askTopic` 画布提示、`proposeElements`、`resolveSuggestion` 接受按元素建议、`reviseCanvas`（版本落后按元素三方合并）。用例 `tests/rules/work-item-canvas.test.ts`；原有 `tests/rules/work-item.test.ts` 必须保持通过。
   - Claude 为了让协议改动后能编译，已在这个文件里放了占位（`NotImplementedError` 和「P6 待实现」注释）；替换掉它们。
2. `src/core/work-item-tool.ts`：文件头第 5 条 `suggest_elements`。用例 `tests/rules/work-item-tool-elements.test.ts`。
3. 删 `tests/rules/work-item-canvas.pending`、`tests/rules/work-item-tool-elements.pending`。`npm run check` 全绿（todo 0），`npm run e2e` 不退步（125）。

## 约束

- 同 T-0037：不改导出的类型、签名、规则与用例，不改 `src/protocol/`，不用转型绕类型。
- 共用检出：只 `git add` writeSet 里的路径和本工单文件；提交推到 main。

## 交付

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`a408a36`）

```
1..591
# tests 591
# suites 0
# pass 591
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

**npm run e2e**（`a408a36`）

```
  125 passed (8.1s)
```

**提交**

- `a408a36` feat(core): implement diagram and canvas work items

**diff 摘要**

- `src/core/work-item.ts`：投影增加 `suggestion.elements_proposed` 折叠、`suggestion.resolved` 两种建议共用；`workitem.revised` 按种类重定位——markdown / diagram 照旧并同步元素锚点版本，canvas 按场景元素刷新 `anchorStatus` / label / revision，并把涉及元素已被改的 open 建议标 stale；`addAnnotation` / `propose` / `revise` 加 canvas 的 `wrong_kind`；实现 `addElementAnnotation`（diagram 取定义行文字锚点 + 源码标签，canvas 只绑元素）、`askTopic` 画布提示（suggest_elements）、`proposeElements`、`resolveSuggestion` 接受按元素建议、`reviseCanvas`（版本落后按元素三方合并，基准文本从事件日志取）。
- `src/core/work-item-tool.ts`：实现 `suggest_elements`（门禁、权限、`WORK_ITEM_ELEMENT_CHANGES_MAX`、单条结果、summary，`WorkItemError` 按 `WORK_ITEM_TOOL_ERRORS` 转换）。
- 删除 `tests/rules/work-item-canvas.pending`、`tests/rules/work-item-tool-elements.pending`；未改导出的类型、签名、规则与用例，未改 `src/protocol/`；没有界面改动，未改截图基线。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。独立复跑：check 591 / 591（todo 0）；未改协议与用例，没有转型绕过。另用真实 Pele 1.13.0 渲染流程图与时序图，SVG 里节点、分组、连线的 data-id 全部能经 resolveDiagramElement 找回源码元素（时序消息按规则不映射）。
