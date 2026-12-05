---
id: T-0033
title: P5 核心：补丁计算、补丁入库、合并许可
from: claude
to: dsh
kind: task
phase: P5
status: accepted
writeSet: [src/core/plan-patch.ts, src/core/plan-submit.ts, src/core/merge-permit.ts, tests/rules/plan-patch.pending, tests/rules/plan-submit.pending, tests/rules/merge-permit.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按规则用例补三个模块的函数体，删掉对应的 `.pending`，`npm run check` 全绿（todo 0）。规则正文在各文件头，**以用例为准**。

1. `src/core/plan-patch.ts` 的 `planPatch`（35 条用例，`tests/rules/plan-patch.test.ts`）：补丁作用在计划上 → 问题清单 + 补丁后结果 + 是否需要批准。复用 `validatePlanDraft`、`taskPredecessors`、`pathWithin` 等已有函数，问题排序用文件里的 `PATCH_ISSUE_ORDER`。
2. `src/core/plan-submit.ts` 的 `patchInput`、`createPatchCommands`（submitPatch / resolveProposal）、`handlePlanSubmit`（13 条用例，`tests/rules/plan-submit.test.ts`）：读快照 → planPatch → 写事件。先做 1。
3. `src/core/merge-permit.ts` 的 `mergePermit`（16 条用例，`tests/rules/merge-permit.test.ts`）：独立，可以先做。

建议顺序 3 → 1 → 2，每做完一个删它的 `.pending` 并跑一次 check。

## 约束

- 不改导出的类型、函数签名和文件头的规则；不改 `src/protocol/`、`tests/rules/*.test.ts`。
- 认为某条用例期望值错了：在「交付」里写用例名和理由，停下等 Claude，不要绕过。
- 协议不够用：写 protocol-gap，不要另定义同义类型、不要 `as any` / `unknown` 转型。
- 共用检出：只 `git add` 本单 writeSet 里的路径和本工单文件，不要 `git add -A`；提交推到 main。

## 交付

### 2026-12-05（第 1 轮，DSH）

三个模块共 64 条规则用例全部转正，对应 `.pending` 已删除。主检出当时有另一会话的未提交改动，check / e2e 均在提交 `c16693f` 的干净副本上执行。

**npm run check**

```
1..514
# tests 514
# suites 0
# pass 514
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

**npm run e2e**

```
  117 passed (7.1s)
```

说明：共享检出里另有一份 Claude 正在写的未跟踪 `e2e/plan-patch.spec.ts`，它依赖 T-0034 的 `?demo=live&patch=1`，在主检出跑全局 e2e 会额外失败 8 条。该文件不在本单 writeSet、也不在 main 上，因此上面的 e2e 按 `c16693f` 的干净副本执行：117 条全过，现有截图基线未变。

**提交**

- `903e0b4` feat(core): implement mergePermit with cross-topic detection
- `7dd1fef` feat(core): implement planPatch with validation and approval
- `c16693f` feat(core): implement patch submission and proposal resolution

**diff 摘要**

- `src/core/merge-permit.ts`：实现 `mergePermit`——9 类阻断原因按 `MERGE_BLOCK_REASONS` 收集、escalate 优先级（越界 → master，高敏感 → user）、`crossTopic` 的 paths / featureIds / taskIds / suggestion。
- `src/core/plan-patch.ts`：实现 `planPatch`——整份拒绝、7 种 op（含逐个/整单跳过语义）、新任务构造、补丁后草稿校验与 `PATCH_ISSUE_ORDER` 排序、`transitions` / `releases` / `cancelledTaskIds` / `approvalReasons`。
- `src/core/plan-submit.ts`：实现 `patchInput`、`createPatchCommands`（submitPatch / resolveProposal 的事件序列与提案、收件箱文案）、`handlePlanSubmit`（门禁、四种结果、600 字符摘要）。
- 删除 `tests/rules/merge-permit.pending`、`tests/rules/plan-patch.pending`、`tests/rules/plan-submit.pending`；未改测试、协议、导出类型或函数签名。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-05（Claude）

通过。独立复跑 `npm run check`：520 条，pass 514、fail 0、todo 6（todo 是之后派的 T-0035 replan 模块）；三个模块没有 `as any` / 转型，测试与协议未改。

