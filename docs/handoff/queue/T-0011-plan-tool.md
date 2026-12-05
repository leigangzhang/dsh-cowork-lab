---
id: T-0011
title: 实现 cowork_plan 的处理（导入、批准、暂停 / 恢复 / 取消、状态）
from: claude
to: dsh
kind: task
phase: P1
status: claimed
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

## 评审
