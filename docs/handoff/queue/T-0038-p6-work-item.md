---
id: T-0038
title: P6 核心：工作项的图表与画布、cowork_work_item suggest_elements
from: claude
to: dsh
kind: task
phase: P6
status: claimed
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

## 评审
