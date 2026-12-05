---
id: T-0012
title: 实现编排器（派发轮经端口投递、上报、评审结果）
from: claude
to: dsh
kind: task
phase: P1
status: open
writeSet: [src/core/orchestrator.ts, tests/rules/orchestrator.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/orchestrator.ts` 的 `createOrchestrator`（runRound、taskReport、recordReview），让 `tests/rules/orchestrator.test.ts` 的 10 条用例全部通过，然后删掉 `tests/rules/orchestrator.pending`。

## 约束

- 规则以用例为准，正文在文件头。组合已有模块：`planDispatchRound`、`handleTaskReport`、`renderDispatchText`、`PlanStore.snapshot`；不复制它们的逻辑。
- 只经端口与 `TopicDirectory`（`src/ports/topic-directory.ts`）碰外部；时间只用 `ports.clock.now()`。
- 每次 append 后逐条 publish；一个投递的事件一次 append；投递失败不中断后面的投递。
- 测试替身 `tests/fixtures/topics.ts` 是 Claude 写的，不改。
- 不改导出的类型和签名，不改用例；觉得用例错了在「交付」写出来。

## 交付

## 评审
