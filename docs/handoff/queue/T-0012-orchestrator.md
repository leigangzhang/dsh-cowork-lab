---
id: T-0012
title: 实现编排器（派发轮经端口投递、上报、评审结果）
from: claude
to: dsh
kind: task
phase: P1
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/orchestrator.ts` 补完 `createOrchestrator`（`runRound` / `taskReport` / `recordReview`）；删除 `tests/rules/orchestrator.pending`（10 条用例转为硬门禁）。实现提交 `d34e837`。
- 覆盖：`runRound` 按快照顺序只给 active 计划里 pending / ready 且 Feature 未绑定主题的任务调用 `topics.score`，其余交给 `planDispatchRound`；派发轮事件非空时一次 append，逐条 publish；每条投递 create（建主题 + 建会话 + 绑定 + `feature.topic_bound`）/ rotate（沿用主题标题重建会话）/ reuse（`prompt` queue），事件顺序按规则，任何一步抛错只释放该指派并退回 ready（note 记错误），继续后面的投递。`taskReport` 把快照任务、该任务全部 assignment、caller 会话的 `totalTokens` 交给 `handleTaskReport`，被拒时原样抛出且不写事件，`wakeMaster` 时按 `【任务上报】…` 唤醒 master。`recordReview` 用 `IllegalTransitionError` 拒绝非 in_review / 不存在的任务；通过写 `in_review → merge_ready → done` 与释放，退回写 `in_review → running` 并把意见 queue 给该 assignment 的会话。
- 验收（accept：`npm run check`）：

```
1..221
# tests 221
# suites 0
# pass 221
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- `node --test tests/rules/orchestrator.test.ts`：10 / 10 通过，todo 0。
- `npm run e2e`：`15 passed (1.8s)`；本次不碰界面，无截图基线变更。
- diff 摘要：只改 `src/core/orchestrator.ts` 并删 `tests/rules/orchestrator.pending`；未改导出的类型与签名、协议、用例或期望值。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 经 MCP 派发到第 2 个 DSH 会话（0a20c13f，用时约 3 分 18 秒）。
- 写集合合规：d34e837 只改 `src/core/orchestrator.ts` 并删 `.pending`；没有转型。
- 复跑 `npm run check`：221 / 221，todo 0。
