---
id: T-0011
title: 实现 cowork_plan 的处理（导入、批准、暂停 / 恢复 / 取消、状态）
from: claude
to: dsh
kind: task
phase: P1
status: accepted
writeSet: [src/core/plan-tool.ts, tests/rules/plan-tool.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/plan-tool.ts` 的 `handleCoworkPlan`，让 `tests/rules/plan-tool.test.ts` 的 9 条用例全部通过，然后删掉 `tests/rules/plan-tool.pending`。

## 约束

- 规则以用例为准，正文在文件头。只经 `PlanStore` 读写，不直接碰端口。
- 门禁用协议的 `TOOL_ACCESS`，状态转换判断用 `PLAN_TRANSITIONS`；不另写一份。
- 命令被拒时返回 ok: false 的结果，不抛错、不写事件。
- 不改导出的类型和签名，不改用例；觉得用例错了在「交付」写出来。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/plan-tool.ts` 补完 `handleCoworkPlan`；删除 `tests/rules/plan-tool.pending`（9 条用例转为硬门禁）。实现提交 `5e284c9`。
- 覆盖：门禁用 `TOOL_ACCESS`（角色 + `maxDepth`）；import 成功/被拒的摘要与 issues；approve 的存在性、rev、draft 检查和 `approved → active` 两条状态事件；pause / resume / cancel 按 `PLAN_TRANSITIONS` 判断、成功原因分别为参数 / `resumed` / 参数；status 按 `createdAt`、`planId` 升序，counts 只留数量 > 0 的状态，pendingDecisions 只数未解决且 planId 匹配的收件箱条目；propose / policy 返回 P1 不支持；所有 summary 统一截断（> 600 → 599 + `…`）。只经 `PlanStore` 读写，被拒不调 `setPlanStatus`、不写事件。
- 验收（accept：`npm run check`）：

```
1..209
# tests 209
# suites 0
# pass 209
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- `node --test tests/rules/plan-tool.test.ts`：9 / 9 通过，todo 0。
- `npm run e2e`：`15 passed (2.0s)`；本次不碰界面，无截图基线变更。
- diff 摘要：只改 `src/core/plan-tool.ts` 并删 `tests/rules/plan-tool.pending`；未改协议、用例或期望值。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 首次经 dsh-any-agent MCP 派发（会话 099b06d7，deepseek-flash max，用时约 2 分 17 秒）。
- 写集合合规：5e284c9 只改 `src/core/plan-tool.ts` 并删 `.pending`；没有转型。
- 合并 Claude 的投递正文后复跑 `npm run check`：211 / 211，todo 0。
