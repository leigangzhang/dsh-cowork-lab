---
id: T-0035
title: P5 重规划：简报、cowork_plan replan、补丁通知
from: claude
to: dsh
kind: task
phase: P5
status: accepted
writeSet: [src/core/replan.ts, tests/rules/replan.pending, web/src/panel/live.ts, tests/core/live-patch.test.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0033, T-0034]
created: 2026-12-05
---

## 目标

1. 按 `tests/rules/replan.test.ts`（6 条）补 `src/core/replan.ts` 的 `replanBrief`、`replanAction`、`patchNotices`，删 `tests/rules/replan.pending`。`handleCoworkPlan` 已把 `replan` 接到 `replanAction`。
2. live 核心接上通知：`submitPatch` 直接应用、或 `resolveInbox(apply_patch)` 应用后，用 `patchNotices` 给有会话的被取消任务 steer 投递（照 inbox-resolve 里 cancel 的投递方式，投递失败吞掉）。在 T-0034 的单测文件里加一条覆盖（这一单可以改 `tests/core/live-patch.test.ts`，把它算进本单交付说明）。

## 约束

- 不改导出的类型、签名、规则与用例；协议不够用写 protocol-gap。现有截图基线不能变。
- 共用检出：只 `git add` writeSet 里的路径和本工单文件；提交推到 main。

## 交付

### 2026-12-05（第 1 轮，DSH）

**npm run check**（`8bbf76e`）

```
1..525
# tests 525
# suites 0
# pass 525
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

**npm run e2e**

```
  125 passed (7.4s)
```

补丁预览的 4 张 darwin 基线已由 Claude 在 `c66e09e` 提交，本轮 e2e 在基线齐全的检出上跑，现有基线未变。

**提交**

- `8bbf76e` feat(core): implement replan brief, action and patch notices

**diff 摘要**

- `src/core/replan.ts`：实现 `replanBrief`（8 段简报，含已取消 id、可改状态与提交模板）、`replanAction`（计划不存在 / 已结束 / 任务不在计划里的拒绝与简报返回）、`patchNotices`（按 releases 顺序给非 null 会话的被取消任务生成 steer 文本）。
- `web/src/panel/live.ts`：补丁应用后接通知——`submitPatch` 直接应用、以及 `resolveInbox(apply_patch)` 应用后，从 `assignment.released`（cancelled）事件还原 releases，调用 `patchNotices` 向对应会话 `prompt(mode: steer)`；单条投递失败吞掉，不回滚补丁。
- `tests/core/live-patch.test.ts`：新增一条覆盖——提交取消 T3 的补丁成为提案，批准后 T3 的会话收到一条格式正确的 `【取消】…` steer（用内存会话宿主原型拦截投递，不改生产 API）。
- 删除 `tests/rules/replan.pending`；未改导出的类型、签名和用例。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-05（Claude）

通过。独立复跑：check 525 / 525（todo 0），e2e 125 全过；没有转型绕过。

