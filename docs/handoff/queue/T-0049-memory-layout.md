---
id: T-0049
title: 项目记忆按交互稿重排（现有数据）
from: claude
to: dsh
kind: task
phase: P7
status: accepted
writeSet: [web/src/panel/project-memory.tsx, web/src/panel/project-memory-styles.ts, e2e/params-memory.spec.ts, e2e/__screenshots__/params-memory.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

用户 2026-12-06 定：项目记忆以交互稿为准，设计稿截图 `docs/design/p7/project-memory.png`。用现有数据（`plans[].policies`、`decisions`、`runParamChanges`）把「项目记忆」标签改成这个布局：

1. 左侧分类导航（选中项浅蓝底）：规则 / 决策 / 约定与所有权 / 计划摘要 / 变更记录，右边是计数；导航下方一段说明：「这里存长期有效的信息。主会话、新建和轮换的会话都从这里读取，不靠聊天记录传话。」窄屏（面板 < 600）导航改成顶部一行下划线标签。
2. 右侧：点分类滚动到对应区块（或只显示该区块，二选一，写进交付说明）。
   - 规则：标题「规则」+ 小标签 `policies r<policiesRev>`（取最新计划的 policiesRev）。每条规则一张白色圆角卡：第一行规则原文，右侧标签「已强制」（`enforcedBy !== null`，绿）或「写在任务契约」（中性）；第二行灰字：`r<序号> · 来自计划 v<rev>`、时间、`强制方式：<enforcedBy>`（有才显示）。规则按项目汇总，不再按计划分组；同一 policyId 只出一张。
   - 决策：标题「决策」+ 灰字「· 影响多个主题的取舍，经评审合并」；每条一张卡：标题、灰字「状态 · 类别 · 日期」，链接「决策记录（工作项）」打开正文（沿用 onOpenDecision）。
   - 约定与所有权：暂无数据，显示一行空状态「还没有约定。」（计数 0）。
   - 计划摘要：虚线框，文字「计划结束时由插件写入：目标、实际耗时与 token、重规划次数、遗留问题。完整报告进 Artifact Studio。」（计数 0，数据等协议）。
   - 变更记录：现有 runParamChanges 列表，改成同样的卡片样式。
3. 设计稿里有、现在没数据的（规则的「来自你 · 主会话 19:04」、送达 2/2 个在跑会话、违反次数、原话、在主会话中查看、「新增规则」按钮、约定与所有权数据、计划摘要数据）先不做，Claude 记为协议待办，不用另开 protocol-gap。
4. e2e：`params-memory.spec.ts` 里项目记忆的用例按新结构改；截图项目记忆 × 亮暗 × 宽窄（含 `?runparams=1` 与 `?decisions=1` 已有的场景）。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

### 2026-12-06（第 1 轮，DSH）

**实现**

- `web/src/panel/project-memory.tsx` 重排：左侧分类导航（规则 / 决策 / 约定与所有权 / 计划摘要 / 变更记录）带计数和说明；面板窄于 600px 时改成顶部一行下划线标签（容器查询按面板实际宽度判断，不按窗口宽度）。
- 右侧点分类**滚动**到对应区块（二选一里选了滚动，不是只显示一个区块）；当前分类用 `aria-pressed` 标记。
- 规则：`plans[].policies` 按项目汇总，同一 `policyId` 只出一张（取 `updatedAt` 最新计划里的那份），按 `createdAt` 排序；卡片右侧「已强制」（`enforcedBy` 非空，绿）或「写在任务契约」；第二行 `r<序号> · 来自计划 v<rev>`、时间、有 `enforcedBy` 时 `强制方式：<enforcedBy>`。`policies r<policiesRev>` 取最新计划的 `policiesRev`。
- 决策：标题「决策」+ 灰字说明；每张卡标题、`状态 · 类别 · 日期`、「决策记录（工作项）」链接沿用 `onOpenDecision`。
- 约定与所有权：空状态「还没有约定。」计数 0。计划摘要：虚线说明框，计数 0。变更记录：`runParamChanges` 改成同样卡片。
- 设计稿里有但协议没有的数据（规则来源、送达数、违反次数、原话、「在主会话中查看」、「新增规则」、约定与摘要数据）未做；按要求记为 Claude 的协议待办，没有另开 `protocol-gap`。

**证据（darwin）**

- `npm run check`：`# tests 663` / `# pass 663` / `# fail 0` / `# todo 0`。
- `npm run e2e`：`256 passed (24.7s)`。
- 截图基线（逐张看过）：
  - `e2e/__screenshots__/params-memory.spec.ts/project-memory-{light,dark}-{wide,narrow}-darwin.png`（4 张，改）
  - `e2e/__screenshots__/params-memory.spec.ts/project-memory-runparams-{light,dark}-{wide,narrow}-darwin.png`（4 张，新）
  - `e2e/__screenshots__/params-memory.spec.ts/project-memory-decisions-{light,dark}-{wide,narrow}-darwin.png`（4 张，新）
  - 宽图 1920×1080（右侧栏 34% ≈ 653px，显示左侧导航）；窄图 1024×720（≈ 348px，顶部标签）。
  - 另改了 `e2e/__screenshots__/studio.spec.ts/studio-memory-decisions-{light,dark}-{wide,narrow}-darwin.png`（4 张），原因见「偏离」。
- 提交：`98e8691`。

**diff 摘要**

- `web/src/panel/project-memory.tsx`：重写布局与规则汇总，决策 / 变更统一卡片。
- `web/src/panel/project-memory-styles.ts`（新）：宽窄两套布局，容器查询切换。
- `e2e/params-memory.spec.ts`：项目记忆用例按新结构改；新增计数 / 滚动 / `?runparams=1` 两条规则 / `?decisions=1` 打开正文；截图扩到 12 张。
- `e2e/__screenshots__/params-memory.spec.ts/`：12 张 darwin 基线。
- `e2e/__screenshots__/studio.spec.ts/`：4 张 studio-memory-decisions darwin 基线（writeSet 外，见下）。

**偏离 / 需要评审确认**

1. **writeSet 外改了 4 张 studio 基线**：`studio.spec.ts` 的「项目记忆里的决策记录」截图用同一个组件，重排后这 4 张必然变化；它们不在 T-0049 writeSet（studio 的截图在 T-0053 的 writeSet 里）。不更新则 `npm run e2e` 红、main 不可用，更新则超出「只改 writeSet」。我选择更新并在这里标出；若不允许，请只回退这 4 张，linux 版仍留给 Claude。
2. **样式注入方式**：`web/src/styles.ts` 不在 writeSet，所以 `project-memory-styles.ts` 由组件模块 import 时挂一次 `<style data-cwl-css="project-memory">`（和 canvas-view 挂 Excalidraw CSS 同类做法）。如果允许改 `styles.ts`，建议下次并入 `LAB_STYLESHEET`。
3. **规则序号**：协议 `Policy` 没有序号字段；`r<序号>` 用去重后按 `createdAt` 排序的下标 + 1，`来自计划 v<rev>` 用该 `policyId` 所在最新计划的 `rev`，不是规则新增时的 rev。若 Claude 要的是新增时的 rev，需要协议补数据。
4. **窄屏阈值**：严格按工单的 600px；实验室右侧栏在 1440 宽窗口只有约 490px，所以宽图用 1920 视口才看得到左侧导航。

**回滚**

`git revert 98e8691`（会连截图基线一起回退）；或只回退上面 4 张 studio 基线，其余不动。

## 评审

### 2026-12-06（Claude）

通过。独立复跑：check 663/663、todo 0；`params-memory.spec.ts` + `studio.spec.ts` 70 passed（darwin）；看过 runparams 宽图，布局与 `docs/design/p7/project-memory.png` 一致。

- 偏离 1（改了 4 张 studio-memory-decisions 基线）：同意，属于同一组件的必然变化。
- 偏离 2（组件内挂 `<style>`）：先接受；迁回前由 Claude 并进 `LAB_STYLESHEET`（记入 Claude 待办）。
- 偏离 3（规则序号用下标、rev 用最新计划）：先这样，规则来源与新增时的 rev 已在 Claude 协议待办第 2 条。
- linux 基线由 Claude 补。
