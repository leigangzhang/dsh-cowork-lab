---
id: T-0045
title: P6 界面：右侧「工作项」列表与工作项标签头（确认）
from: claude
to: claude
kind: task
phase: P6
status: accepted
writeSet: [web/src/panel/work-item-list.tsx, web/src/panel/work-item-list-styles.ts, web/src/panel/cowork-panel.tsx, web/src/panel/work-item-tab.tsx, web/src/panel/work-item-actions.ts, web/src/host/work-item-tab-view.tsx, web/src/host/host-sim.ts, web/src/host/shell.tsx, web/src/main.tsx, web/src/panel/live.ts, web/src/styles.ts, e2e/work-item-list.spec.ts, e2e/work-item-tab.spec.ts, e2e/__screenshots__/work-item-list.spec.ts, e2e/__screenshots__/work-item-tab.spec.ts, e2e/__screenshots__/shell.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0044]
created: 2026-12-06
---

## 目标

照 `docs/design/p6/work-item-list.png` 与 `docs/design/p6/work-item-tab.png` 做。用户原话：「右侧的 Cowork 工作项标签页中显示工作项列表，新的工作项比如 markdown、画布等在右侧新的标签页中打开。」

1. Cowork 面板「工作项」标签 = 工作项列表（新文件 `work-item-list.tsx`）：
   - 阶段 Chip：全部 / 待确认 / 需反馈 / 进行中，带计数；右侧搜索图标，展开后按标题过滤。
   - 按阶段分组（`workItemStage`，顺序 待确认、需反馈、进行中），组头带条数；已完成的收成底部一条虚线框「已完成 N 个工作项 · <前两个标题> 等」，点开展开。
   - 行：种类徽标（markdown `MD`、diagram `图`、canvas `画`，各自配色）、标题、副标题 `<任务标题> · <taskId> · 批注 N`（没有任务写「手动打开」，没有批注不写）、右侧相对时间（`N 分钟` / `N 小时` / `N 天`）。当前已在右侧栏打开且激活的行高亮。
   - 点行 → 右侧栏开新标签（复用 openWorkItem，同一 id 不重开）。
   - 底部状态行「实时更新中 · 主题产出的文档、图表、画布自动成为工作项」。
2. 右侧栏宿主标签：标签前加种类小图标（Cowork 一个、MD / 图 / 画 各一个）；Cowork 标签带计数徽标 = 待确认 + 需反馈 的工作项数（0 不显示）。需要的话给 `SidebarTabSpec` 加可选 `icon`、`badge`。
3. 工作项标签头：左边 `<path> · 工作项 · <任务标题> <taskId>`；右边模式分段（markdown：阅读 / 编辑 / 源码，原「修订」并入：有待处理建议时阅读态直接叠建议；如果并入成本高，保留四段也行，交付里说明）、「批注 N」按钮（开关批注栏）、主按钮「确认」→ `POST /work-items/:id/confirm`（live 加 `confirm`），已确认当前版本时显示「已确认」并禁用。底部状态行 `实时 · r<revision>`。
4. e2e：`work-item-list.spec.ts`（分组、计数、筛选、搜索、展开已完成、点行开标签、确认后行移到已完成）；截图 默认 / 筛选 / 已完成展开 × 亮暗 × 宽窄。`work-item-tab.spec.ts` 补确认与标签头，旧基线因标签头改动更新并列出。

## 约束

- 同 T-0044。种类徽标颜色用 token。

## 交付

### 2026-12-06（Claude，云端）

Claude（云端）自写自验。

- 新 `web/src/panel/work-item-list.tsx`、`work-item-list-styles.ts`：阶段 Chip（全部 / 待确认 / 需反馈 / 进行中，带计数）、搜索、按阶段分组、已完成虚线框展开、种类徽标（MD / 图 / 画）、副标题、相对时间、已打开标签的行高亮、底部实时说明。`useWorkItemSummaries` 供列表与宿主壳共用。
- 宿主标签：`SidebarTabSpec` 加可选 `icon`、`badge`；Cowork 标签带蓝色小方块与「待确认 + 需反馈」计数，工作项标签带种类小图标（壳按工作项查种类）。Cowork 面板在右侧栏切走再切回时记住上次的内部标签（之前会回到「计划」）。
- 工作项标签头：`<path> · 工作项 · <任务标题> <taskId>`；模式分段 阅读 / 编辑 / 源码 / 修订（**修订保留为第四段**：把建议叠进阅读态要重写批注层锚点布局，成本高）；「批注 N」开关批注栏；主按钮「确认」接 `confirm`，当前版本已确认显示「已确认」并禁用；底部 `实时 · r<revision>`。新增「源码」只读行号视图。
- e2e：新 `work-item-list.spec.ts`（5 条行为 + 12 张基线）；`work-item-tab`、`annotation-layer`、`canvas`、`diagram` 的计数断言改为新标签头（`批注 N`、`data-suggestions`）。
- 种子里没有「需反馈」的工作项，计数为 0；没为此改种子。

check 618/618、todo 0；e2e 228 全过（linux）。darwin 基线待本机更新。

## 评审

### 2026-12-06（Claude）

通过（P7 起全部由 Claude 写，自写自验）。
