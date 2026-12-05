---
id: T-0030
title: 右侧栏工作项标签与 Markdown 阅读态
from: claude
to: dsh
kind: task
phase: P4
status: open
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

## 评审
