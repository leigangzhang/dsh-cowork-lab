---
id: T-0067
title: 迁回前整改：work item 改名为 document，协议 2.0.0
from: claude
to: dsh
kind: task
phase: P8
status: accepted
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

**2026-12-13 · 第 1 轮**

### 改动摘要

- 第一步：只读文档让出名字。`DOCUMENT_KINDS / DocumentKind / DocumentSummary / DocumentView / DocumentsInput / documentList / documentView` 分别改为 `GENERATED_DOC_KINDS / GeneratedDocKind / GeneratedDocSummary / GeneratedDocView / GeneratedDocsInput / generatedDocList / generatedDocView`；`src/core/documents.ts` → `src/core/generated-docs.ts`，`tests/rules/documents.test.ts` → `tests/rules/generated-docs.test.ts`；路由改为 `GET /generated-docs`、`GET /generated-docs/:docId`，列表响应字段 `documents` → `docs`，`docId` 未改。
- 第二步：work item → document。`WorkItem* / WORK_ITEM* / workItem* / workitem / work-item / work_item` 按对照表改为 `Document* / DOCUMENT* / document* / document`；事件 `workitem.*` → `document.*`；工具 `cowork_work_item` → `cowork_document`、`CoworkWorkItem*` → `CoworkDocument*`；服务端路由 `/work-items…` → `/documents…`、`:workItemId` → `:documentId`；文件名、CSS 类名、testid 同步改名。协议里的 `'work-item'` 字符串枚举（`ArtifactRef.kind`、`STUDIO_CATEGORIES`、`StudioTarget.kind`）和工作室 `entryId` 前缀一并改为 `'document'`。
- 浏览器代码里裸的 `workItem` 局部变量 / 参数按约束改为 `doc`（`plan-dag.tsx` 的 DAG 详情、`live.ts` 的种子、`demo-design.ts` 的 `linkDocument` 参数）；方法名、对象字段仍为 `document`。未触碰 `EditableDocument`、`AnnotatedDocument`、`document-outline`。
- 协议：`PROTOCOL_VERSION` 升 `2.0.0`，`docs/protocol.md` 更新当前名字并新增 2.0.0 版本行（含两张对照）；`e2e/shell.spec.ts` 的协议版本期望同步为 `2.0.0`。
- 名字冲突检查：`DocumentSummary / DocumentView / DocumentKind / DOCUMENT_KINDS` 原本被只读文档占用，第一步让出后才落到工作项；`EditableDocument`、`AnnotatedDocument`、`DocumentOutline`、`DocumentBody`（文档标签内的本地组件）没有和任何新名字冲突，未另起别名。
- 为保持界面行为不变，`src/core/studio.ts` 的同时间条目排序固定为 `decision / input / output / report / document`（document 排最后）。直接按新 `entryId` 排序会让工作室卡片换位，e2e 截图因此变红；固定类别顺序后恢复原顺序。
- 截图基线只做路径机械改名、内容未改：`e2e/__screenshots__/work-item-list.spec.ts` → `document-list.spec.ts`、`work-item-tab.spec.ts` → `document-tab.spec.ts`、`annotation-layer.spec.ts/work-item-edit-*.png` → `document-edit-*.png`；对应 e2e 文件名同步改为 `document-list / document-preview / document-tab.spec.ts`。改名前后的 PNG 在 list/tab 两组 hash 一致。未执行 `e2e:update`，也未 `shots -- push`；中心 main 里的基线路径仍是旧名，换机 `shots -- pull` 后需要同步重命名（PNG 内容不变）。
- 未改：界面中文、`visual/targets.mjs` 的 `id / title / board / notes`、设计稿文件名、`web/src/shared/`、历史交接文档与工单、`docs/design/`。未提交 git，改动全部留在工作区。

### 验收 1：`npm run check`

```text
1..725
# tests 725
# suites 0
# pass 725
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1709.284917
```

（exit 0，用例数与改动前一致，仍是 725。）

### 验收 2：`CI=1 npm run e2e`

```text
  299 passed (29.3s)
```

exit 0。行为用例和截图比对全部通过，没有失败清单。协议版本 1.12.0 → 2.0.0 只是顶部一行小字，像素差低于 `maxDiffPixelRatio: 0.002`，所以 shell/studio 等截图没有变红；未更新任何截图基线。

### 验收 3：`npm run visual:diff`

```text
✗ main-overview    全图 34.57%  内容 51.0%
✗ plan-dag         全图 3.30%  内容 16.0%
✓ plan-list        全图 0.31%  内容 5.0%
✓ plan-gantt       全图 0.37%  内容 4.1%
✗ topics           全图 12.24%  内容 46.5%
✗ memory           全图 6.74%  内容 40.7%
✓ run-params       全图 0.41%  内容 4.5%
✗ studio           全图 14.44%  内容 43.6%
✓ activity         全图 0.15%  内容 1.3%
✗ work-item-read   全图 0.38%  内容 6.3%
✗ work-item-edit   全图 6.70%  内容 37.5%
✗ diagram          全图 4.72%  内容 25.4%
✗ canvas           全图 2.13%  内容 20.7%
```

exit 0；与改动前逐页数字完全一致（target id 属于「不改」项，仍是 `work-item-*`）。

### 验收 4：grep 剩余项

命令：

```bash
grep -rniE "work_?-?item" src web/src tests e2e scripts skills visual/targets.mjs
```

剩余 10 行：

```text
web/src/panel/demo-design.ts:155:/** scene=work-item-edit（WorkItemDoc.dc.html）：包含快速开始、内联 Mermaid 块与注意事项清单的后续版本。 */
web/src/panel/demo-design.ts:1509:    const isEditScene = designScene() === 'work-item-edit'
web/src/panel/demo-design.ts:1622:      // 默认场景（WorkItemSidebar）：一条批注，两处建议（新增 BOM 说明、邮件改站内通知）。
web/src/panel/editable-document.tsx:2: * 工作项编辑态（P4 Claude 接入 T-0031 BlockEditor；对齐设计稿 WorkItemDoc）：
web/src/kit/kit-styles.ts:782:/* 阅读态头部与状态行按 WorkItemSidebar 设计稿；编辑 / 图表 / 画布仍用上面的基础样式。 */
web/src/shared/ui/card.tsx:2: * Card: the list-item container shared by the work-item list and the comment
web/src/shared/ui/styles.ts:11: *    visible class contract of the panel and the work-item viewer does not
web/src/shared/theme.ts:16:/** The semantic colour roles shared by the panel and the work-item viewer. */
visual/targets.mjs:46:  { id: 'work-item-read', title: '工作项 · 阅读', board: 'WorkItemSidebar', clip: 'section[aria-label="右侧栏"]', hide: [HOST_TABS], notes: ['宿主 MarkdownText 渲染', '批注 · 宽度', '左侧 Cowork 区只放'], query: DESIGN, view: 'panel', steps: ['panel-tab-documents', 'document-row-W1'], wait: 'document-tab' },
visual/targets.mjs:47:  { id: 'work-item-edit', title: '工作项 · 编辑', board: 'WorkItemDoc', clip: 'section[aria-label="工作项查看器"]', hide: [HOST_TABS], notes: ['批注贴在被批注的位置旁', '粘贴图片自动上传'], query: `${DESIGN}&scene=work-item-edit`, view: 'panel', steps: ['panel-tab-documents', 'document-row-W1', 'document-mode-edit', 'edit-block-3'], wait: 'block-editor-input', limits: ENGINE },
```

逐条说明：

1. `demo-design.ts:155`：设计稿文件名 `WorkItemDoc.dc.html`；同行的 `scene=work-item-edit` 是视觉目标 id 对应的演示场景，两者都属于「不改」。
2. `demo-design.ts:1509`：`designScene() === 'work-item-edit'` 是视觉目标 `work-item-edit` 的场景名，改了会对不上 `visual/targets.mjs` 的受保护 id。
3. `demo-design.ts:1622`：注释里的设计稿文件名 `WorkItemSidebar`。
4. `editable-document.tsx:2`：注释里的设计稿文件名 `WorkItemDoc`。
5. `kit-styles.ts:782`：注释里的设计稿文件名 `WorkItemSidebar`。
6. `shared/ui/card.tsx:2`：`web/src/shared/` 按约束不改，这是英文注释。
7. `shared/ui/styles.ts:11`：同上，`web/src/shared/` 注释。
8. `shared/theme.ts:16`：同上，`web/src/shared/` 注释。
9. `visual/targets.mjs:46`：`id: 'work-item-read'` 与 `board: 'WorkItemSidebar'` 属于「不改」的 `id` / `board`；`steps` / `wait` 已改为 `panel-tab-documents`、`document-row-W1`、`document-tab`。
10. `visual/targets.mjs:47`：`id: 'work-item-edit'`、`board: 'WorkItemDoc'` 属于「不改」；`query` 里的 `scene=work-item-edit` 是跟随受保护 id 的场景名，不是 testid；`steps` 已改为 `document-*`。

### 协议缺口 / 用例异议

无。`src/protocol/` 的改动严格按对照表执行；测试期望只改了事件类型、工具名、路由、字段名和 testid，中文与 Markdown 期望未改，未删未跳过用例。

## 评审

2026-12-13 Claude 验收通过：协议 diff 归一化后只剩名字与版本号；`studio.ts` 的同时刻排序改为先按类别，复现改名前顺序（照单接受）；check 725、e2e 299、visual:diff 各页数字与改名前一致；基线已重写。剩余 `work-item` 字样：演示场景名 `work-item-edit`（与对比目标 id 一致）、`web/src/shared/` 注释、设计稿文件名。
