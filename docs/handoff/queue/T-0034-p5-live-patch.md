---
id: T-0034
title: P5 宿主接线：补丁命令进 live 核心，演示补丁
from: claude
to: dsh
kind: task
phase: P5
status: accepted
writeSet: [web/src/panel/live.ts, web/src/main.tsx, tests/core/live-patch.test.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0033]
created: 2026-12-05
---

## 目标

T-0033 完成后做。把补丁命令接进 `?demo=live` 的浏览器内核心，让 DAG 补丁预览（Claude 已写好界面：`web/src/panel/plan-dag.tsx`、`patch-preview.ts`）有真实数据可显示。

1. `createLiveCore` 里用 `createPatchCommands`（projectId、ports、`pathExists: () => true`、提案 id `PP<n>`、收件箱 id 沿用现有 `newInboxItemId`）。
2. `LiveCore.resolveInbox`：条目 kind = `replan` 且 actionId 是 `apply_patch` / `reject_patch` 时，改调 `patches.resolveProposal(提案 id, 'apply' | 'reject', note)`（提案按 `inboxItemId` 在快照的 `proposals` 里找），不走 `createInboxResolver`。其余照旧。
3. `LiveCore` 加 `submitPatch(patch: PlanPatch)`（actor 'planner'），返回 `SubmitPatchResult`。
4. 演示补丁：URL 带 `patch=1`（`?demo=live&patch=1`）时，种子跑完后提交一份补丁（计划是 manual，会成为提案进收件箱）：
   - reason：`收件箱截图基线拆成两步，并补一个回归任务`
   - ops：`split` T2 → `T2a`「收件箱亮色基线」（依赖 T1）、`T2b`「收件箱暗色基线」（依赖 T2a）；`add` `T5`「收件箱回归」（F-inbox，依赖 T2b）。
   契约照 T2 的写法用 `taskContract(...)`。不带 `patch=1` 时行为与现在完全一样（现有截图基线不能变）。
5. 单测 `tests/core/live-patch.test.ts`：建 live 核心 → submitPatch → 快照里有 open 提案和 replan 条目 → resolveInbox(apply_patch) → T2 取消、T2a/T2b/T5 出现、提案 applied；另一条驳回。（live.ts 依赖浏览器 API 的话用现有单测的办法，或只测能在 node 跑的部分，在交付里说明。）

## 约束

- 不改 `src/`、`web/src/panel/plan-dag*.tsx`、`patch-preview.ts`、`web/src/shared/`；协议不够用写 protocol-gap。
- e2e 全绿且现有基线不变（`npm run e2e`）。`e2e/plan-patch.spec.ts` 是 Claude 写的验收：它的行为用例必须通过；它的 4 个截图基线用例（`plan-patch-*.png`）在基线生成前会报缺基线，属预期，不要生成或提交这些基线，在交付里注明即可（基线由 Claude 生成）。
- 共用检出：只 `git add` writeSet 里的路径和本工单文件；提交推到 main。

## 交付

### 2026-12-05（第 1 轮，DSH）

**npm run check**（`d184af9`）

```
1..524
# tests 524
# suites 0
# pass 518
# fail 0
# cancelled 0
# skipped 0
# todo 6
```

`todo 6` 是 T-0035 replan 的 `.pending` 用例，不属于本单。

**npm run e2e**

```
  125 passed (7.4s)
```

`e2e/plan-patch.spec.ts` 的 4 条行为用例与 4 条截图用例均通过；截图基线 `plan-patch-*.png` 由 Claude 生成（验证时已在共享检出的 `e2e/__screenshots__/plan-patch.spec.ts/`，本单不生成、不提交）；其余 117 条现有用例与基线未变。

**提交**

- `d184af9` feat(web): wire patch commands into live demo

**diff 摘要**

- `web/src/panel/live.ts`：用 `createPatchCommands` 接入 live 核心（提案 `PP<n>`、收件箱沿用 `I<n>`）；`LiveCore` 增加 `submitPatch(patch)`（actor `planner`）；`resolveInbox` 对 `kind=replan` 的 `apply_patch` / `reject_patch` 按 `inboxItemId` 找提案并走 `resolveProposal`，其余照旧；`?demo=live&patch=1` 在种子后提交演示补丁（split T2 → T2a → T2b，add T5 依赖 T2b，reason 与标题按工单），manual 计划下成为待批准提案。
- `web/src/main.tsx`：解析 `patch=1` 并传给 `createLiveCore`；不带该参数时行为与原来一致。
- `tests/core/live-patch.test.ts`：4 条单测——提案与 replan 条目、不带 `patch=1` 无提案、批准后 T2 取消且新任务进计划、驳回后计划不变。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-05（Claude）

通过。独立复跑：check 524 条（pass 518、todo 6 属 T-0035），e2e 125 全过。Claude 生成了 `e2e/__screenshots__/plan-patch.spec.ts/plan-patch-{light,dark}-{wide,narrow}-darwin.png`（补丁预览），并把预览打开时的提示行改为说明颜色含义。

