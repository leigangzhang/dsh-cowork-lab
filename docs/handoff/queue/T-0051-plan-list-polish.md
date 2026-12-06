---
id: T-0051
title: 列表视图：筛选、列与行展开
from: claude
to: dsh
kind: task
phase: P7
status: accepted
writeSet: [web/src/panel/plan-list.tsx, web/src/panel/plan-list-styles.ts, e2e/plan-list.spec.ts, e2e/__screenshots__/plan-list.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

按设计稿「计划 · 列表视图」补齐 T-0027 的列表（数据全部来自现有 PlanViewData / Projection，不改协议）：

1. 顶部一行：状态筛选 chip「全部 N / 运行中 N / 待你审核 N / 异常 N / 排队 N / 已完成 N」（异常 = 受阻、疑似停滞、无响应一类；按 TASK_STATUS 归类，写进文件头注释），选中一个只显示该类行，组头计数跟着变。
2. 列改为：任务（任务号 + 标题）/ 状态 / 依赖（前驱任务号，没有写「—」）/ 用时 / 预计（活跃耗时 / 契约估计分钟）/ 更新（最近进展的相对时间，用 `lastProgressAt`，没有写「—」）/ 行尾入口：有待处理收件箱项的写「收件箱」，有会话的写「会话」（会话入口沿用现有 openWorkItem 或宿主模拟里已有的打开会话函数，没有就只显示文字并在交付里说明）。原来的 开工 / 完成 / token 三列收进行展开。用时超出预计时用时变琥珀（`var(--cwk-warn)`）。
3. 组头：`▾ <Feature 标题> · <完成 x/y>`，可点折叠。
4. 点行展开详情（同 DAG 详情条的字段：会话、开工、完成、活跃耗时、token 已用 / 预计、派发次数），再点收起；同时只展开一行。
5. 表头可点排序（任务号、状态、用时），再点反向；默认按 Feature 分组内的计划顺序。
6. 文件头注释里「列表是默认视图」改掉（DAG 才是默认）。
7. 设计稿里的「上下文」列、组头的主题名与「续 N」、「只看关键路径」要协议或核心数据，先不做。
8. 窄屏沿用容器查询：只留任务、状态、用时 / 预计。
9. e2e：筛选、展开、排序；截图默认 / 筛选 / 展开 × 亮暗 × 宽窄。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

### 2026-12-06（第 1 轮，DSH）

**实现**

- 状态筛选 chip：全部 / 运行中 / 待你审核 / 异常 / 排队 / 已完成，计数取 `observation.counts`；归类写进 `plan-list.tsx` 文件头：
  - 运行中 = reserved / dispatched / running
  - 待你审核 = reported / in_review / merge_ready
  - 异常 = blocked / suspect / replanning
  - 排队 = pending / ready
  - 已完成 = done；全部含 cancelled
  选中后只显示该类行，空组隐藏，组头 `完成 x / y` 按筛选后的行算。
- 列：任务（任务号 + 标题）/ 状态 / 依赖（`taskPredecessors` 的前驱任务号，没有「—」）/ 用时（`activeMinutes`）/ 预计（`SIZE_ESTIMATE_MINUTES[estimate.size]`）/ 更新（`lastProgressAt` 相对 `data.now`）/ 行尾入口。
- 行展开：点行或任务号展开，详情同 DAG 详情条（会话、开工、完成、活跃耗时、token 已用 / 预计、派发次数）；同时只展开一行，再点收起。
- 表头排序：任务号（数字序）、状态（`TASK_STATUSES` 顺序）、用时（null 在两端都排最后），再点反向；排序只在 Feature 组内，组顺序不变。默认保持计划顺序。
- 组头 `▾ <Feature 标题> · 完成 x / y` 可点折叠；折叠后行隐藏，计数保留。
- 窄屏沿用 `.cwl-plan-card` 容器查询（≤360px）：只留任务、状态、用时、预计；依赖 / 更新 / 入口不占列。入口在窄屏做成 hover / focus 行尾浮层，所以 diagram / canvas / work-item-tab 里「hover 行 → 点入口」的既有脚本还能用。
- `plan-list-styles.ts`（新）按 T-0049 的做法由组件挂一次 `<style data-cwl-css="plan-list">`，覆盖旧八列网格。
- 文件头「列表是默认视图」已改成「DAG 才是默认」。

**证据（darwin）**

- `npm run check`：`# tests 663` / `# pass 663` / `# fail 0` / `# todo 0`。
- `npm run e2e`：`274 passed (32.5s)`。
- 截图基线（逐张看过）：
  - 改：`e2e/__screenshots__/plan-list.spec.ts/plan-list-{light,dark}-{wide,narrow}-darwin.png`（4 张，默认）
  - 新：`plan-list-filtered-{light,dark}-{wide,narrow}-darwin.png`（4 张）
  - 新：`plan-list-expanded-{light,dark}-{wide,narrow}-darwin.png`（4 张）
- 提交：`d3e4c9b`。

**diff 摘要**

- `web/src/panel/plan-list.tsx`：筛选、七列、展开详情、排序、折叠、窄屏。
- `web/src/panel/plan-list-styles.ts`（新）：筛选项、七列 / 窄屏四列、组头、详情、入口浮层；运行时挂 style。
- `e2e/plan-list.spec.ts`：筛选 / 展开 / 排序 / 折叠用例；截图改成默认 / 筛选 / 展开三态。
- `e2e/__screenshots__/plan-list.spec.ts/`：4 张改 + 8 张新。

**缺口 / 需要评审确认**

1. **「收件箱」入口没做（数据不够，没绕过）**：需要知道任务有没有未处理的 `InboxItem`。`Projection.inbox` 有这份数据，但 `PlanViewData` 不带，`PlanViews` / `cowork-panel` 不在本工单 writeSet，传不进 `PlanList`。现在行尾只做「会话」；要做收件箱入口，需要 Claude 把 `inbox` 加进 `PlanViewData`（或在 `PlanViews` 传给 `PlanList`），属于改 view model，不是协议变更。建议下一条小工单处理。
2. **「会话」入口的语义**：「有工作项的会话」沿用现有 `openWorkItem`，打开的是工作项标签（宿主没有单独的打开会话函数）；有 session 但没有工作项的显示不可点文字「会话」。这与工单「沿用 openWorkItem」一致，但标题写「会话」、打开工作项，评审时请确认能接受。
3. **「预计」列的理解**：我按「用时 = 活跃耗时」「预计 = 契约估计分钟」两列做；工单括号里的「活跃耗时 / 契约估计分钟」如果是想让「预计」一列显示 `活跃 / 估计`（例如 `5 分 / 30 分`），说一声我改。当前「用时超出预计」按 `activeMinutes > estimate` 变琥珀；种子数据都在预计内，所以没有琥珀截图，逻辑在代码里。
4. 窄屏筛选 chip 用一条横向滚动行（六项在 328px 放不下），符合「顶部一行」但不折行。
5. 「上下文」列、组头主题名 / 续 N、只看关键路径按工单第 7 条没做。
6. linux 基线留给 Claude。

**回滚**

`git revert d3e4c9b`（代码与 12 张 darwin 基线一起回退）。

## 评审

### 2026-12-06（Claude）

通过。独立复跑：check 663/663；`plan-list.spec.ts` 17 passed（darwin）；看过展开态宽图，筛选、七列、行展开符合设计稿。

- 缺口 1（收件箱入口）：记为 Claude 待办，`PlanViewData` 带上每个任务的待处理收件箱项。
- 2（「会话」打开工作项）：先接受；真正打开会话要宿主接口，迁回时接。
- 3（用时 / 预计两列）：两列即可，保持。
- 4、5、6：接受；linux 基线由 Claude 补。
