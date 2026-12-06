---
id: T-0052
title: 甘特：图例、刻度切换与依赖提示
from: claude
to: dsh
kind: task
phase: P7
status: accepted
writeSet: [web/src/panel/plan-gantt.tsx, web/src/panel/plan-gantt-styles.ts, e2e/plan-gantt.spec.ts, e2e/__screenshots__/plan-gantt.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

按设计稿「计划 · 甘特视图」补齐 T-0028 的甘特（不改协议、不改 core 的 ganttLayout）：

1. 头部一行：左「预计完成 <时间>」（所有 bar 的最晚结束，取 layout），右侧分段「小时 / 天」与「适应」按钮：小时 = 现在的刻度；天 = 按天刻度（跨度不足一天时禁用）；适应 = 把整段时间缩到面板宽度、不横向滚动。
2. 底部图例：实际运行 / 已完成 / 预计 / 取消，样式与条一致（设计稿还有「空闲未上报、等审批、阻塞、关键路径」，需要新数据，先不做，Claude 记待办）。
3. 悬停条：在现有提示里加「前驱 T1、T2 · 后继 T6」。
4. 受阻（blocked）的任务：条用 `var(--cwk-danger)` 描边并在条后写状态文字（例「受阻」）；有待处理收件箱项的条后写「待审核」。
5. e2e：刻度切换、适应、悬停依赖；截图默认 / 天刻度 × 亮暗 × 宽窄。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

### 2026-12-06（第 1 轮，DSH）

**实现**

- 头部一行：左「预计完成 <layout.to>」（跨天补 `M/D`），右侧「小时 / 天」分段 +「适应」。
  - 小时 = 原来的 15 / 30 / 60 / 120 分钟自动刻度；天 = 本地午夜刻度（标签 `M/D`），跨度不足一天时禁用。
  - 适应 = `data-fit="true"`，去掉窄屏 520px 最小宽度并关掉横向滚动；宽屏本来就放得下，按下只是状态。
- 底部图例：实际运行 / 已完成 / 预计 / 取消，色块与条一致；空闲未上报、等审批、阻塞、关键路径按工单先不做。
- 悬停条：在原提示后加 `· 前驱 <任务号、…> · 后继 <任务号、…>`；前驱用核心 `taskPredecessors`，后继由它反转，没有写「—」。
- 受阻（blocked）：条加 `var(--cwk-danger)` 描边（`data-blocked`），条后写「受阻」；条靠近右边缘时右对齐并加 surface 底色，避免被图表边缘裁掉。
- 样式 `plan-gantt-styles.ts`（新）由组件挂一次 `<style>`，沿用 T-0049 的做法（`styles.ts` 不在 writeSet）。
- 不改 `ganttLayout`、不改协议。

**证据（darwin）**

- `npm run check`：`# tests 663` / `# pass 663` / `# fail 0` / `# todo 0`。
- `npm run e2e`：`283 passed (40.7s)`。
- 截图基线（逐张看过）：
  - 改：`e2e/__screenshots__/plan-gantt.spec.ts/plan-gantt-{light,dark}-{wide,narrow}-darwin.png`（4 张，默认；头部 / 图例 / 受阻）
  - 新：`plan-gantt-day-{light,dark}-{wide,narrow}-darwin.png`（4 张，天刻度）
- 天刻度怎么来的：演示种子的跨度约 1 小时，按工单「跨度不足一天时禁用」，默认状态天按钮是禁用的；天刻度截图用 Playwright fake clock 把核心时钟推进 90,000,000 ms（默认心跳 15 秒 × 6000 次 = 25 小时），再切一次面板标签让 `planViewData` 用新 `now` 重算，不改种子数据、不改 live.ts。
- 提交：`80823a1`。

**diff 摘要**

- `web/src/panel/plan-gantt.tsx`：头部 / 刻度 / 适应、图例、前驱后继、受阻标记、天刻度。
- `web/src/panel/plan-gantt-styles.ts`（新）：头部、分段、图例、fit 覆盖、受阻条与状态文字。
- `e2e/plan-gantt.spec.ts`：头部 / 天禁用、悬停依赖、受阻、适应、天刻度六条用例；截图默认 + 天刻度。
- `e2e/__screenshots__/plan-gantt.spec.ts/`：4 张改 + 4 张新。

**缺口 / 需要评审确认**

1. **「待审核」标记没做**：拿不到任务的未处理 `InboxItem`（`PlanViewData` 不带 inbox，同 T-0051 的缺口），按用户本回合的指示只做「受阻」。等 Claude 把 inbox 带进 view model 后再补「待审核」。
2. **天刻度在默认演示里是禁用的**：种子跨度约 1 小时；上面的 fake clock 只用于 e2e 截图 / 用例。如果希望演示里直接能点到天刻度，需要一条跨度 ≥ 1 天的演示数据（Claude 侧）。
3. **「适应」在宽屏是 no-op**：现有布局本来就按百分比铺满，只有窄屏 520px 最小宽度需要它；e2e 在窄屏验证了 scrollWidth 的前后变化。
4. 图例只做四种；受阻是描边 + 文字，不算第五种 bar kind。linux 基线留给 Claude。

**回滚**

`git revert 80823a1`（代码与 8 张 darwin 基线一起回退）。

### 2026-12-06 第 2 轮（DSH）

**改动**

- 状态文字（「受阻」/「已取消」）不再按实心条结束定位，改按**整条**结束定位：active 条取 `expectedEnd`（含虚线余量），其它取 `bar.end`。
- 右边放不下时：先放条的左侧（右对齐）；左侧也放不下时放条下方。放下方时该行的 label / track 高度 30 → 40，文字在条下方，不压下一行。
- 「右边是否放得下」按当前**可视**时间轴宽度量（`ResizeObserver` 量 `scrollWidth` / `clientWidth` / 标签列宽）：窄屏 520px 最小宽度下默认可视约 52%，T1 的文字落到条下方；点「适应」后可视 100%，回到条后。
- e2e 断言：默认宽屏 `after`、窄屏默认 `below`、点「适应」后 `after`、天刻度 `below`。

**证据（darwin）**

- `npm run check`：`# tests 663` / `# pass 663` / `# fail 0` / `# todo 0`。
- `npm run e2e`：`283 passed (38.1s)`。
- 基线：`plan-gantt.spec.ts` 的 8 张 darwin 全部重生成，逐张看过。默认宽图「受阻」在 17:30 虚线余量之后；窄屏默认与天刻度在条下方；没有和任何条重叠。
- 提交：`c53306f`。

**回滚**

`git revert c53306f`（代码与 8 张 darwin 基线一起回退）。

## 评审

### 2026-12-06 第 1 轮（Claude）

退回小改（reopen）。check 663/663、`plan-gantt.spec.ts` 14 passed；头部、刻度、图例、依赖提示都对。只有一处：默认截图里 T1 的「受阻」文字压在虚线余量段上，看不清；改成放在整条（含虚线余量）结束之后，右边放不下就放左侧或下方，不与任何条重叠。缺口 1–4 接受（「待审核」与跨天演示数据记入 Claude 待办）。

### 2026-12-06 第 2 轮（Claude）

通过。check 663/663、`plan-gantt.spec.ts` 14 passed；默认宽图里「受阻」已放到虚线余量之后，不再重叠。linux 基线由 Claude 补。
