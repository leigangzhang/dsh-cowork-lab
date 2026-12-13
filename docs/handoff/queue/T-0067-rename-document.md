---
id: T-0067
title: 迁回前整改：work item 改名为 document，协议 2.0.0
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [src, web/src, tests, e2e, scripts, skills, visual/targets.mjs, docs/protocol.md]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

按 dsh-cowork V0.6 计划 §4.5 第 2 项（决定 D2），把 lab 的 `work item` 改名为 `document`，协议升 `2.0.0`。只改名字，行为和界面文字不变：界面上仍叫「工作项」。

`src/protocol/` 平时只有 Claude 改；本单由用户 2026-12-13 指定 DSH 执行，按下面的对照表做，不做表外的协议改动。

## 对照表

**第一步：先给现有的只读文档让出名字**（P8 的计划、补丁、契约、交接文档，由投影生成）：

| 现名 | 新名 |
|---|---|
| `DOCUMENT_KINDS` / `DocumentKind` | `GENERATED_DOC_KINDS` / `GeneratedDocKind` |
| `DocumentSummary` / `DocumentView` | `GeneratedDocSummary` / `GeneratedDocView` |
| `documentList` / `documentView` / `DocumentsInput` | `generatedDocList` / `generatedDocView` / `GeneratedDocsInput` |
| `src/core/documents.ts`、`tests/rules/documents.test.ts` | `generated-docs.ts`、`generated-docs.test.ts` |
| `GET /documents`、`GET /documents/:docId` | `GET /generated-docs`、`GET /generated-docs/:docId`，响应字段 `documents` → `docs` |

`docId` 不改。

**第二步：work item → document**

| 现名 | 新名 |
|---|---|
| `WorkItem*`、`WORK_ITEM*`、`…WorkItem…` | `Document*`、`DOCUMENT*`、`…Document…` |
| `workItem…`、`workItemId` | `document…`、`documentId` |
| 事件 `workitem.*` | `document.*` |
| 工具 `cowork_work_item`，类型 `CoworkWorkItem*` | `cowork_document`，`CoworkDocument*` |
| 路由 `/work-items…`、参数 `:workItemId` | `/documents…`、`:documentId` |
| 文件名、CSS 类名、testid 里的 `work-item` / `workitem` | `document` |

## 约束

- 浏览器代码里不要用裸的 `document` 作局部变量、参数名（会遮住 DOM 全局）；用 `doc`。撞到现有名字（如 `EditableDocument`、`AnnotatedDocument`、`document-outline`）时停下来写明，不要自行另起一套。
- 不改：界面上的中文（「工作项」等）、`visual/targets.mjs` 里的 `id` / `title` / `board` / `notes`（只改 `steps`、`wait`、`query` 里跟着改名的 testid）、设计稿文件名（`WorkItemDoc`、`WorkItemSidebar`）、`web/src/shared/`、历史交接文档与工单、`docs/design/`。
- 测试期望值只允许跟着改名（事件类型、工具名、路由、字段名）；中文与 Markdown 期望值不变，不删不跳过用例。
- `PROTOCOL_VERSION` 改为 `2.0.0`；`docs/protocol.md` 同步名字并在版本表加 2.0.0 一行（列出上面两张对照）。
- 不提交 git，改动留在工作区。不改截图基线。

## 验收

- `npm run check` 全绿，用例数仍是 725。
- `grep -rniE "work_?-?item" src web/src tests e2e scripts skills visual/targets.mjs` 只剩上面「不改」列出的项，逐条说明。
- `CI=1 npm run e2e`：行为用例全过。截图比对预计只有带协议版本号的画面不同；把失败清单和原因写进交付，不要更新基线。
- `npm run visual:diff` 各页数字与改动前一致。

## 交付

## 评审
