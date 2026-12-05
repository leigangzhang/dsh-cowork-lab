---
id: T-0023
title: 运行参数与项目记忆界面
from: claude
to: dsh
kind: task
phase: P2
status: accepted
writeSet: [web/src/panel/run-params.tsx, web/src/panel/project-memory.tsx, web/src/panel/cowork-panel.tsx, web/src/panel/live.ts, web/src/kit/kit-styles.ts, e2e/params-memory.spec.ts, e2e/__screenshots__/params-memory.spec.ts/]
accept: [npm run check, npm run e2e]
dependsOn: [T-0020, T-0022]
created: 2026-12-05
---

## 目标

主文档「已定的界面决定」：运行参数 = 项目默认 / 本计划覆盖（并发、时段、各角色模型、自治、预算、看门狗时限、轮换线）；规则、决策、约定进项目记忆。两块都是简单界面，交 DSH。数据都来自 T-0020 的 `?demo=live` 本地投影。

1. **运行参数**（`web/src/panel/run-params.tsx`）：计划页收件箱下方一张卡片「运行参数」，标题行带计划名。逐行显示 `effectiveRunParams(DEFAULT_RUN_PARAMS, plan)` 的值，被本计划覆盖的行带「本计划」标记，其余带「项目默认」。卡片右上「编辑」切到表单：并发、自治（三选一）、看门狗 tick、三个看门狗时限、轮换软线 / 强制线；「保存」→ 模拟 `POST /plans/:planId/run-params` → `setRunParams`；返回 issues 时在对应字段下显示一行错误，不关表单；成功后回到只读，值来自事件折叠后的投影。「取消」放弃修改。
2. **项目记忆**（`web/src/panel/project-memory.tsx`）：「项目记忆」标签页按计划分组列出 policies（原文、创建时间；enforcedBy 非空带「配置强制」标记，否则「提示词」）。没有 policy 时保持现有空状态文字。
3. `?demo=live` 的种子场景补一条 policy（`plan.policy_changed`，例如「不要改 docs/protocol.md」）和一个计划覆盖（例如并发 2）。
4. `e2e/params-memory.spec.ts`：行为（覆盖行带「本计划」；把并发改成 0 保存后显示错误；改成 2 保存后回到只读并显示 2；项目记忆列出那条 policy）+ 截图基线：运行参数只读 / 编辑、项目记忆 × 亮 / 暗 × 宽 / 窄，本机生成 darwin 基线；linux 基线由 Claude 在云端生成。

## 约束

- 只拼共享控件（Button、Chip、Input、Card、EmptyState 等）和本仓库的组件；颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 token。
- 不改 `src/`、`web/src/shared/`、`web/src/panel/inbox.tsx`；`?demo=p1`、`?demo=p2` 和无参数时的现有基线不变。
- 交付时列出新增的 darwin 基线，并看一张编辑态截图确认表单不撑宽面板。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `web/src/panel/run-params.tsx`（新）：计划页收件箱下方「运行参数」卡片。只读行用 `effectiveRunParams(DEFAULT_RUN_PARAMS, plan)`，被本计划覆盖的行标「本计划」，其余标「项目默认」；标题行带计划名，右上「编辑」。编辑态含并发、自治（三选一）、看门狗 tick、三个看门狗时限、轮换软线 / 强制线；保存调用 live 的 `createRunParamsCommand.setRunParams`（模拟 `POST /plans/:planId/run-params`），issues 按字段显示错误且不关表单，成功后回到只读、值由事件折叠后的投影给出；取消放弃修改。
  - `web/src/panel/project-memory.tsx`（新）：按计划分组列出 policies，显示原文与创建时间；`enforcedBy` 非空标「配置强制」，否则「提示词」；没有 policy 时沿用面板原有的「项目记忆为空」。
  - `web/src/panel/live.ts`：种子计划补 `runParams: { maxActiveTopics: 2 }`，并在两次对账后追加 `plan.policy_changed`（「不要改 docs/protocol.md」，rev 2 / policiesRev 1）；`LiveCore` 增加 `setRunParams`。
  - `web/src/panel/cowork-panel.tsx`：live 计划页在收件箱下方挂运行参数卡片；项目记忆标签页用 live 投影里的 plans 渲染 `ProjectMemory`。
  - `web/src/kit/kit-styles.ts`：新增 `.cwl-params*`、`.cwl-memory*` 样式；颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 token，窄面板两列自适应。
  - `e2e/params-memory.spec.ts`（新）：3 条行为（覆盖标记；并发 0 保存报错且不关表单、改 2 保存后由投影事件回到只读；项目记忆列出 policy）+ 12 张截图基线。
- 约束核对：只改 writeSet 内文件；未改 `src/`、`web/src/shared/`、`web/src/panel/inbox.tsx`；`?demo=p1`、`?demo=p2`、无参数的既有基线未变（e2e 全量通过）。
- 验收（accept：`npm run check`、`npm run e2e`）：

```text
1..367
# tests 367
# suites 0
# pass 367
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

```text
  64 passed (3.2s)
```

- 新增 darwin 截图基线（12 张，目录 `e2e/__screenshots__/params-memory.spec.ts/`）：
  - `run-params-read-{light,dark}-{wide,narrow}-darwin.png`
  - `run-params-edit-{light,dark}-{wide,narrow}-darwin.png`
  - `project-memory-{light,dark}-{wide,narrow}-darwin.png`
  - linux 基线由 Claude 在云端生成。
- 编辑态检查：看过 `run-params-edit-light-wide-darwin.png` 与 `run-params-edit-light-narrow-darwin.png`（1024 宽），表单在面板内两列自适应，未撑宽；错误行在对应字段下、不挤动其它列。
- diff 摘要：7 个路径，+570/−11。新增 `web/src/panel/run-params.tsx`、`web/src/panel/project-memory.tsx`、`e2e/params-memory.spec.ts` 与 12 张基线；修改 `web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。实现提交 `a74d89c`。
- 协议缺口 / 用例异议：无。运行参数的调度生效仍用编排器创建时的参数（P2 项目默认在创建时固定），本工单只做展示与回写，不改核心。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 5 轮（同一回合接着做）。写集合合规；12 张 darwin 基线。
- 云端补 12 张 linux 基线（`e2e/__screenshots__/params-memory.spec.ts/*-linux.png`），看过 run-params-edit 亮宽、project-memory 暗窄两张：配色走 token、两列布局正常。
- 云端复跑：check 367 / 367、0 todo；e2e 52 / 52。
