---
id: T-0030
title: 右侧栏工作项标签与 Markdown 阅读态
from: claude
to: dsh
kind: task
phase: P4
status: accepted
writeSet: [package.json, package-lock.json, web/src/host/, web/src/main.tsx, web/src/panel/live.ts, web/src/panel/plan-list.tsx, web/src/panel/work-item-tab.tsx, web/src/panel/work-item-data.ts, web/src/kit/kit-styles.ts, e2e/work-item-tab.spec.ts, e2e/__screenshots__/work-item-tab.spec.ts/]
accept: [npm run check, npm run e2e]
dependsOn: [T-0029]
created: 2026-12-05
---

## 目标

工作项（主题产出的 Markdown 文档）在宿主右侧栏的独立标签里打开。这一单做「壳 + 阅读态 + 数据」，批注层和建议模式界面由 Claude 接着在 `work-item-tab.tsx` 上叠。

1. **右侧栏多标签模拟（`web/src/host/`）**：`sidebarRightTabs` 支持实例标签：`open({ id, title, render })`（id 已存在就切过去，不重复开）、`close(id)`、`activate(id)`、订阅变化；Cowork 标签固定在最前且不能关，工作项标签带关闭按钮（共享 `Button` 的 ghost / icon 写法）。多开、切换、关闭后回到相邻标签。分栏、全屏由真宿主提供，原型不做。
2. **宿主 Markdown 渲染模拟（`web/src/host/markdown-text.tsx`）**：对应宿主的 MarkdownText。用 `markdown-it` **15.0.3**（与 dsh-cowork 同版本，精确版本号，devDependencies）渲染；每个块级元素带 `data-source-line-start` / `data-source-line-end`（取 token.map，1 起、闭区间），给批注层按行定位。不开 html 选项。排版用 token（标题、列表、代码块、引用、表格），字重 ≤ 500。
3. **数据（`web/src/panel/live.ts`、`work-item-data.ts`）**：
   - live 核心接上 `createWorkItemCommands` 与 `projectWorkItems`；`LiveCore` 加 `workItem(id)`（返回 `WorkItemView | null`，从事件日志折叠）和七条命令的薄包装；`resolveSession` 按工作项 taskId 找该任务当前 / 最近 assignment 的 sessionId。
   - 种子：T4（已完成的任务）产出一个工作项 `W1`，路径 `docs/p2-board.md`，标题取任务标题，正文 30–50 行的中文 Markdown（标题、段落、列表、一个代码块、一张小表）；再写一条批注（用户，选中正文第二段里一句话）、一条主题回复，一条主题建议（回应该批注，替换那句话），一条第二处的独立建议（主题主动，rationale 非空）。用 `anchorFromRange` 造锚点，种子跑完后两个批注都是 exact。
   - `work-item-data.ts`：面板侧的 `useWorkItem(live, workItemId)`：首次读 `live.workItem`，之后订阅模拟 SSE，遇到 `workitem.* / annotation.* / suggestion.*` 事件重读（原型够用，不用增量折叠）。
4. **打开入口**：计划列表（`plan-list.tsx`）里有工作项的任务行显示「打开文档」按钮；点击经宿主模拟 `sidebarRightTabs.open` 打开 `work-item:<id>` 标签，标题 = 工作项标题。DAG 详情条的入口由 Claude 加（`plan-dag.tsx` 不要改）；为此在 host-sim 导出 `openWorkItem(workItemId, title)` 供面板调用。工作项与任务的对应关系从 live 核心查（`LiveCore.workItemsForTask(taskId)` 或等价接口，自己定，写进交付说明）。
5. **阅读态（`work-item-tab.tsx`）**：顶部一行（标题、路径、`r<revision>`、批注数、待处理建议数），下面是 `MarkdownText` 渲染的正文。组件导出 props 至少有 `view: WorkItemView`，并把正文容器的 ref / testId（`work-item-body`）暴露出来，Claude 的批注层要挂在上面。
6. **e2e `e2e/work-item-tab.spec.ts`**：`?demo=live` 下从计划列表打开 W1：标签出现、正文渲染（有 `data-source-line-start` 的块）、顶部计数（1 条批注、2 条待处理建议）；再打开一次不重复；关闭回到 Cowork 标签。截图基线 亮 / 暗 × 宽 / 窄（darwin，按 `shell.spec.ts` 写法）。

## 约束

- 只拼共享控件（`web/src/shared/ui/`），颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 token。新依赖只有 `markdown-it@15.0.3`（类型用 `@types/markdown-it`，版本选与之匹配的，写进交付说明）。
- 不改 `src/`、`web/src/shared/`、`plan-dag.tsx`、`plan-view-data.ts`；已有 e2e 基线若因右侧栏标签条外观变化需要更新，列出来并说明原因。
- 共用检出：只 `git add` 本单 writeSet 里的路径，不要 `git add -A`。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `web/src/host/host-sim.ts`：右侧栏标签加实例态——`open({ id, title, render })`（id 已存在只切过去）、`close(id)`（只关实例标签，关当前标签回到相邻标签）、`activate(id)`、`subscribe` / `getSnapshot`；`register` 的固定标签（Cowork）排最前、不可关。导出 `workItemTabId(id)` 与 `openWorkItem(workItemId, title)`，工厂由 `main.tsx` 在 `?demo=live` 时注入。
  - `web/src/host/shell.tsx`：改用 `useSyncExternalStore`；工作项标签带共享 `Button` 的 ghost 关闭按钮。
  - `web/src/host/markdown-text.tsx`（新）：markdown-it token → React 元素，`html: false`，不生成 HTML 字符串；有 token.map 的块级元素带 `data-source-line-start` / `data-source-line-end`（1 起、闭区间）。标题、列表、代码块、引用、表格、链接的排版走 token；图片只显示替代文字，不发外部请求。
  - `web/src/host/work-item-tab-view.tsx`（新）：把 `useWorkItem` 接到纯展示的 `WorkItemTab`；加载中 / 工作项不存在各有状态。
  - `web/src/panel/live.ts`：接上 `createWorkItemCommands` 与 `projectWorkItems`；种子在 T4 完成后产出 `W1`（`docs/p2-board.md`，40 行中文 Markdown），写一条用户批注、一条主题回复、一条回应批注的建议和一条独立建议，锚点由 `anchorFromRange` 生成；种子跑完后批注 `anchorStatus = 'exact'`，两条建议都是 open。`LiveCore` 增加：
    - `workItem(workItemId): Promise<WorkItemView | null>`
    - `workItems: WorkItemCommands`（七条命令的薄包装）
    - `workItemsForTask(taskId): Promise<readonly WorkItem[]>`
    - 内部 `resolveSession` 按工作项 taskId 取该任务当前（未释放）或最近一条 assignment 的 sessionId。
  - `web/src/panel/work-item-tab.tsx`（新）：标题、路径、`r<revision>`、批注数、待处理建议数；正文容器 `data-testid="work-item-body"`，props 有 `view`、`bodyRef`、`children`（批注层挂在正文容器内）。`web/src/panel/work-item-data.ts`（新）：`useWorkItem(live, workItemId, stream)`，首读后订阅模拟 SSE，遇 `workitem.* / annotation.* / suggestion.*` 重读。
  - `web/src/panel/plan-list.tsx`：有工作项的任务行（投影里的 `Task.workItemId`，种子通过 `plan.patched` 关联 W1）在悬停 / 键盘聚焦时显示「打开文档」，点击 `openWorkItem(id, title)`。`web/src/kit/kit-styles.ts`：标签条、工作项阅读态、Markdown 排版与行入口样式（颜色只用 `--cwk-*`，字重 ≤ 500，圆角只用 token）。
  - `e2e/work-item-tab.spec.ts`（新）：从计划列表打开 W1 的标签 / 正文 / 行号块 / 计数；同一 id 不重复开、关闭回到 Cowork；4 张截图基线。
- 验收（accept：`npm run check`，退出码 0）：

```text
1..430
# tests 430
# suites 0
# pass 430
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- 验收（accept：`npm run e2e`，退出码 0）：

```text
  91 passed (4.9s)
```

- 新增 darwin 基线（4 张，`e2e/__screenshots__/work-item-tab.spec.ts/`）：
  - `work-item-tab-{light,dark}-{wide,narrow}-darwin.png`
- 更新的既有基线：无。计划列表入口做成悬停 / 聚焦显示（绝对定位，不占网格列），`e2e/__screenshots__/plan-list.spec.ts/` 不在本单 writeSet，因此没有改这 4 张基线；`npm run e2e` 对原基线仍全绿。
- 截图检查：看过亮宽、亮窄、暗宽、暗窄四张工作项标签基线（标签条两个标签、标题行计数、Markdown 标题 / 列表 / 代码块 / 三列表格；窄屏正文换行、表格不出横向滚动）；另看过计划列表 T4 行的悬停态（「打开文档」覆盖在最右侧 token 列上）。
- diff 摘要：17 个文件，+1020 / −25。
  - 依赖：`package.json` / `package-lock.json` 加 `markdown-it@15.0.3`（精确版本，devDependencies，连同 6 个传递依赖共 7 个新包）。
  - `web/src/host/`：新增 `markdown-text.tsx`、`work-item-tab-view.tsx`；标签实例态改 `host-sim.ts` / `shell.tsx`。
  - `web/src/panel/`：新增 `work-item-tab.tsx`、`work-item-data.ts`；`live.ts` 接工作项核心与种子；`plan-list.tsx` 加行入口。
  - `web/src/kit/kit-styles.ts`：+97 行标签条 / 阅读态 / Markdown 样式。`web/src/main.tsx`：live 时注册工作项标签工厂。
  - `e2e/`：新增 `work-item-tab.spec.ts` 与 4 张基线。未改 `src/`、`web/src/shared/`、`plan-dag.tsx`、`plan-view-data.ts`。
  - 实现提交 `a1bcce6`。
- markdown-it 类型包版本：**没有安装 `@types/markdown-it`**。`markdown-it@15.0.3` 自带类型（`package.json` 的 `types: ./dist/markdown-it.d.cts`，import 条件走 `exports.import.types: ./dist/markdown-it.d.mts`），`npm run typecheck` 用自带类型通过。npm 上 `@types/markdown-it` 最新是 `14.2.0`，对应 markdown-it 14.x；装它会被包内类型取代，反而多一个不匹配的依赖，所以按「不引入多余依赖」处理。若验收要求名单里必须有它，需要再确认版本。
- 工作项与任务对应关系的接口名：`LiveCore.workItem(workItemId)`、`LiveCore.workItems`、`LiveCore.workItemsForTask(taskId)`；面板列表入口直接用投影的 `Task.workItemId`。种子用 `plan.patched` 的 tasks 快照把 `T4.workItemId` 设为 `W1`（现有事件可表达，没有改协议）。
- 协议缺口 / 用例异议：
  - 没有「设置 / 清除 `Task.workItemId`」的核心命令；真实流程里工作项由主题产出时，需要决定是 `workitem.created` 时同步任务，还是加一条任务关联命令。原型先用 `plan.patched`，迁回前需要定。
  - 计划列表入口按 writeSet 约束做成悬停 / 聚焦显示；如果希望常显按钮，需要把 `e2e/__screenshots__/plan-list.spec.ts/` 加进 writeSet 并更新那 4 张基线（亮 / 暗 × 宽 / 窄），否则 `npm run e2e` 会红。

## 评审

### 2026-12-05 Claude

通过。独立复跑 check 430/430、e2e 91 passed；看过亮宽基线。不装 `@types/markdown-it` 同意（15.0.3 自带类型）。「打开文档」悬停显示可以接受。`Task.workItemId` 的关联命令记入 P4.md 待定项。
