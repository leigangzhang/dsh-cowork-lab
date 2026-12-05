---
id: T-0001
title: 实现调度器 scheduleRound
from: claude
to: dsh
kind: task
phase: P0
status: claimed
writeSet: [src/core/scheduler.ts, tests/rules/scheduler.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/scheduler.ts` 的 `scheduleRound`，让 `tests/rules/scheduler.test.ts` 的 43 条用例全部通过，然后删掉 `tests/rules/scheduler.pending`。

## 约束

- 规则以用例为准，规则正文在 `src/core/scheduler.ts` 文件头。
- 不改导出的类型和签名，不改用例和期望值；需要的辅助函数写在 scheduler.ts 里，或复用 `src/core/paths.ts`。
- 纯函数：不读时钟（用 `input.now`），不修改输入，输出顺序确定。
- 觉得某条用例错了：在「交付」写用例名和理由，不要改。

## 交付

## 评审
