---
id: T-0066
title: 复杂度拆分 C：文档、批注、图表与画布界面
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [web/src/panel/annotation-dom.ts, web/src/panel/annotation-layer.tsx, web/src/panel/block-edit.ts, web/src/panel/block-editor.tsx, web/src/panel/canvas-geometry.ts, web/src/panel/canvas-thumbnail.tsx, web/src/panel/canvas-view.tsx, web/src/panel/diagram-view.tsx, web/src/panel/editable-document.tsx, web/src/panel/mermaid-language.ts, web/src/panel/work-item-list.tsx, web/src/panel/work-item-tab.tsx]
accept: [npm run check]
dependsOn: []
created: 2026-12-12
---

## 目标

写集合内的界面文件里没有圈复杂度 > 20 或认知复杂度 > 15 的函数（约 24 个）。 这是迁回 dsh-cowork 的前置整改（见 [migration.md](../migration.md) 决定 C）。三张单（T-0063、T-0065、T-0066）并行，各只改自己写集合里的文件；新拆出的文件用写集合内原文件名做前缀。

度量命令（在仓库根目录运行；二进制与配置只读引用 dsh-cowork，不要改那个仓库）：

```bash
/Users/ray/Workspace/dsh-cowork/node_modules/.bin/fallow health --no-cache --format json -c /Users/ray/Workspace/dsh-cowork/.fallowrc.jsonc
```

看 `findings[].cyclomatic` / `cognitive`。只超 CRAP 的不在本单（随覆盖率处理）。

## 约束

- 纯重构：行为、文案、DOM 结构、testid、类名、样式都不变。
- 不改导出的类型、函数名和签名；拆出的辅助函数不导出（跨文件时放同目录的新文件，只导出必要的）。
- 不改 `src/protocol/`、`src/ports/`、`web/src/shared/`、`tests/`、`e2e/`、截图基线。规则用例期望值不变。
- 不用抑制注释、不改 fallow 配置或阈值来消掉告警。
- 不做 `work item` 改名（下一步单独做）。
- 不提交 git（沙箱外的 .git 由 Claude 处理），改动留在工作区。
- 分批做，每批后跑 `npm run check`。

## 验收

- 上面的度量命令里，超两项阈值的函数在本单写集合内为 0；做不到的逐个列出函数与理由。
- `npm run check` 全绿（725 条）。
- `CI=1 npm run e2e` 全绿，包含截图比对（基线已放在本工作区）。端口 4173 固定，被另外两张单占用时等一会儿重试，不要结束别人的进程。沙箱里起不了浏览器就写明，由 Claude 跑。

## 交付

2026-12-12 / 第 1 轮（DSH）

### 结论

写集合 12 个文件完成纯重构，24 个超阈值函数全部降到圈复杂度 ≤ 20 且认知复杂度 ≤ 15，按本单阈值过滤为 **0 条**。`npm run check` 725/725，`CI=1 npm run e2e` 299/299（含截图比对）。按工单约束未提交 git，改动留在工作区。

### 度量前后对比

命令（在仓库根目录运行；二进制与配置只读引用 dsh-cowork）：

```bash
/Users/ray/Workspace/dsh-cowork/node_modules/.bin/fallow health --no-cache --format json -c /Users/ray/Workspace/dsh-cowork/.fallowrc.jsonc
```

命令退出码 1 是 fallow 全仓 gate 的正常失败（改造前同样为 1）；本单只看 `findings[].cyclomatic / cognitive` 中 `>20 / >15` 的项。

| 文件 | 函数（改造前位置） | 前 cyc / cog | 后 cyc / cog |
|---|---|---|---|
| canvas-view.tsx | CanvasView (261) | 83 / 188 | 7 / 8 |
| canvas-view.tsx | SidebarThreadCard (1659) | 20 / 24 | 6 / 11 |
| diagram-view.tsx | DiagramView (400) | 50 / 118 | 2 / 4 |
| diagram-view.tsx | DiagramThread (1262) | 18 / 25 | 5 / 9 |
| diagram-view.tsx | DiagramSuggestionCard (1403) | 15 / 19 | 6 / 8 |
| work-item-tab.tsx | WorkItemTab (53) | 42 / 81 | 3 / 11 |
| work-item-list.tsx | WorkItemList (114) | 17 / 25 | 6 / 11 |
| annotation-layer.tsx | AnnotatedDocument (185) | 41 / 86 | 1 / 1 |
| annotation-layer.tsx | ThreadCard (889) | 27 / 33 | 5 / 7 |
| annotation-layer.tsx | `<arrow>` = 307 行 useLayoutEffect 回调 | 21 / 31 | 4 / 3 |
| annotation-layer.tsx | tops (382) | 15 / 17 | layoutAnnotationCards 4 / 3 |
| annotation-layer.tsx | DraftCard (1033) | 14 / 18 | 5 / 9 |
| annotation-layer.tsx | openSuggestions (237) | 12 / 22 | collectOpenSuggestions 8 / 9 |
| annotation-dom.ts | rangeToSource (89) | 23 / 27 | 7 / 4 |
| annotation-dom.ts | collectBlocks (26) | 10 / 16 | 6 / 7 |
| canvas-geometry.ts | hitTestCanvasElement (26) | 16 / 17 | 7 / 9 |
| mermaid-language.ts | token (73) | 17 / 18 | 7 / 6 |
| block-edit.ts | applyBlock (188) | 12 / 17 | 10 / 10 |
| block-edit.ts | applyInsert (238) | 14 / 19 | 4 / 3 |
| block-edit.ts | formatStateAt (298) | 14 / 20 | 2 / 1 |
| canvas-thumbnail.tsx | thumbnailModel (37) | 21 / 32 | 9 / 12 |
| editable-document.tsx | EditableDocument (103) | 11 / 43 | 3 / 10 |
| editable-document.tsx | `<arrow>` = 145 行 useMemo 回调 | 14 / 22 | buildAsideData 1 / 1、locateThreads 9 / 13、locateSuggestions 6 / 8 |
| block-editor.tsx | BlockEditor (219) | 4 / 17 | 2 / 5 |

汇总：改造前写集合内超阈值 **24 个**，改造后 **0 个**。全仓 findings 从 276 条变为 314 条（写集合 81 → 119），新增项都是拆出的小函数的 CRAP-only finding；按工单“只超 CRAP 的不在本单”处理，没有新增 cyc/cog 超限。

### 验收命令输出尾部

`npm run check`（exit 0）：

```text
1..725
# tests 725
# suites 0
# pass 725
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1980.428334
```

`CI=1 npm run e2e`（exit 0）：

```text
  ✓  296 e2e/work-item-tab.spec.ts:68:5 › 截图基线：工作项标签 / light / wide (485ms)
  ✓  297 e2e/work-item-tab.spec.ts:68:5 › 截图基线：工作项标签 / light / narrow (430ms)
  ✓  299 e2e/work-item-tab.spec.ts:68:5 › 截图基线：工作项标签 / dark / narrow (390ms)
  ✓  298 e2e/work-item-tab.spec.ts:68:5 › 截图基线：工作项标签 / dark / wide (447ms)

  299 passed (32.9s)
```

### diff 摘要

只改本单写集合的 12 个文件，没有新增/删除文件：

- `web/src/panel/canvas-view.tsx`、`diagram-view.tsx`、`annotation-layer.tsx`：把状态、ref、effect、定时器和 Excalidraw/CodeMirror/DOM 操作收进同文件的自定义 hook 控制器集群（每个子 hook ≤ 10 个 hook，避免 hook-density 单项超 15）；展示层拆成同文件子组件。`annotation-layer` 的渲染层用普通 render helper 保持原有元素树，不引入额外组件边界。
- `web/src/panel/work-item-tab.tsx`、`work-item-list.tsx`、`editable-document.tsx`、`block-editor.tsx`：同文件子组件 + 自定义 hook，保留原 hook 顺序、ref 注册、effect 依赖和 DOM 顺序。
- `web/src/panel/annotation-dom.ts`、`canvas-geometry.ts`、`mermaid-language.ts`、`block-edit.ts`、`canvas-thumbnail.tsx`：纯函数拆小，保持返回值、边界条件和分支顺序。

未改 `src/protocol/`、`src/ports/`、`web/src/shared/`、`tests/`、`e2e/`、`docs/protocol.md`；导出符号/函数名/签名不变；没有抑制注释、没有改 fallow 配置、没有改截图基线。截图基线未新增或更新，e2e 的截图比对全部通过。

### 风险与说明

- `canvas-view.tsx`（约 102 KB）、`diagram-view.tsx`（约 80 KB）、`annotation-layer.tsx`（约 59 KB）在“只改写集合文件、同文件内拆”的约束下超过了 P2 的 50 KB 警戒线；原文件本已接近或超过 50 KB，这次是因为 hook 控制器和子组件留在同文件。若不接受，可在后续单独开单按写集合前缀拆成新文件。
- `CanvasStage` 和 `annotation-layer` 的一个内联回调认知复杂度正好是 15，按本单的 `> 15` 阈值合规；若外部改用以 `>= 15` 为阈值会多出这两条。
- 新增小函数的 CRAP-only 告警随覆盖率处理，不在本单。
- 未提交 git（工单要求）；回滚方式：`git checkout --` 上述 12 个文件与本工单文件。
- 协议缺口、对规则用例的异议：无。

## 评审

2026-12-12 Claude 验收通过：超阈值 24 → 0。合并后复验：全仓超阈值 0，check 725/725，e2e 299 passed，visual:diff 数字与合并前一致。
