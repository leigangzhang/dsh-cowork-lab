---
id: T-0053
title: 工作室卡片按类型给动作
from: claude
to: dsh
kind: task
phase: P7
status: accepted
writeSet: [web/src/panel/artifact-studio.tsx, web/src/panel/artifact-studio-styles.ts, e2e/studio.spec.ts, e2e/__screenshots__/studio.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

设计稿「Artifact 工作室」里卡片底部的动作按类型不同，现在工作项卡只有「查看」：

1. 工作项卡：查看 + 「打开来源」（有 taskId 时：在右侧 Cowork 面板切到计划并选中该任务，用现有的面板切换 / 选中入口；没有现成入口就只做「查看」并在交付里说明缺什么）。
2. 决策记录卡：查看 + 「项目记忆」（切到右侧「项目记忆」标签）。
3. 报告卡：查看 + 打开来源。输出卡：预览 / 下载 / 删除（下载 = 打开资料地址）。输入卡保持 查看 / 编辑 / 删除；链接类为 打开 / 编辑 / 删除。
4. 卡片右上的时间、类别标签不变。
5. e2e：各类卡片的动作文字与点击结果；截图更新 默认 × 亮暗 × 宽窄。

如果切右侧标签需要改 `cowork-panel.tsx` 或 `live.ts`，不要改，写进交付说明，Claude 来接。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

### 2026-12-06（第 1 轮，DSH）

**实现**

- 工作项卡：只保留「查看」。没有加「打开来源」：要求切到计划并选中该任务，而 `openCoworkPanel` 只支持 tab + `focusInboxItemId`，没有按 taskId 选中的入口；加任务选中要改 `cowork-panel.tsx` / `plan-views.tsx`（不在本工单 writeSet），按约定没动，见下方「缺口」。
- 报告卡：「查看」+「打开来源」。两者都走现有 `openEntry(entry)`，落到报告的 target（计划 / 收件箱）；报告的 `sessionId` 是 null，宿主也没有打开会话的入口，所以没有单独的会话来源可开。
- 决策记录卡：「查看」+「项目记忆」；「项目记忆」用现有 `openCoworkPanel('memory')` 切右侧 Cowork 的项目记忆标签，不需要改 `cowork-panel.tsx` / `live.ts`。
- 输出卡：「预览」/「下载」/「删除」。预览对文件打开原型预览层、对链接打开资料地址；下载 = `window.open(asset.location)`；去掉输出卡的「编辑」。
- 输入卡：文件「查看」、链接「打开」，后面都是「编辑」「删除」。
- 卡片右上时间、类别标签没动；动作仍用现有 `.cwl-studio-actions` 样式，没有新增 CSS。

**证据（darwin）**

- `npm run check`：`# tests 663` / `# pass 663` / `# fail 0` / `# todo 0`。
- `npm run e2e`：`286 passed (34.6s)`。
- 截图基线（逐张看过）：`e2e/__screenshots__/studio.spec.ts/studio-default-{light,dark}-{wide,narrow}-darwin.png`（4 张，默认）。
  - 其他 studio 状态（筛选后 / 列表 / 决策记录 / 项目记忆 / 编辑中）的基线没有重生成：动作文字的变化在这些整页截图里低于 Playwright 的 0.002 像素阈值，复跑仍通过；按工单「截图更新 默认 × 亮暗 × 宽窄」只更新默认 4 张。
- 提交：`e00be64`。

**diff 摘要**

- `web/src/panel/artifact-studio.tsx`：按类型给动作，去掉输出编辑；决策项目记忆、报告打开来源。
- `e2e/studio.spec.ts`：工作项只有查看、报告打开来源、输出预览 / 下载（popup 断言）/ 无编辑、输入查看 / 打开 / 编辑 / 删除、决策项目记忆。
- `e2e/__screenshots__/studio.spec.ts/`：默认 4 张 darwin。

**缺口 / 需要评审确认**

1. **工作项「打开来源」没做**：需要面板支持「切到计划 + 选中 taskId」。现在 `coworkPanelRequest` 只有 `focusInboxItemId`；选中任务还要计划视图接受外部选中，涉及 `cowork-panel.tsx` / `plan-views.tsx` / `plan-dag.tsx`，都不在本工单 writeSet。Claude 接的话建议给 `coworkPanelRequest` 加 `taskId`，计划视图切列表并展开该行，或 DAG 选中该节点。
2. **报告「打开来源」与「查看」落点相同**：报告目标只有计划 / 收件箱，`sessionId` 为 null；如果设计里的「打开来源」指产出会话，需要宿主提供打开会话的入口。
3. 输出「下载」只是打开资料地址（原型不存文件内容）；e2e 断言 popup URL 是 `out/demo/export-demo.html`。
4. linux 基线留给 Claude。

**回滚**

`git revert e00be64`（代码与 4 张默认 darwin 基线一起回退）。

## 评审

### 2026-12-06（Claude）

通过。check 663/663；全量 e2e 286 passed（darwin）；看过默认宽图，各类卡片动作符合设计稿。缺口 1（工作项「打开来源」需 `coworkPanelRequest` 带 taskId、计划视图接受外部选中）记入 Claude 待办；2、3 接受；linux 基线由 Claude 补。
