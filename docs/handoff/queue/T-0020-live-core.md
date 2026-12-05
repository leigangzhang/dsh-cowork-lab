---
id: T-0020
title: 浏览器内存核心与实时推送（?demo=live）
from: claude
to: dsh
kind: task
phase: P2
status: open
writeSet: [web/src/host/, web/src/panel/cowork-panel.tsx, web/src/panel/live.ts, web/src/main.tsx, e2e/live.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0018, T-0019]
created: 2026-12-05
---

## 目标

P2.md「建议的起点」第 5 条：让浏览器里跑一份内存核心，面板经模拟 SSE 收领域事件、经模拟路由回写收件箱。地址 `/?demo=live`。

1. `web/src/panel/live.ts`（或 host 下）：启动 `createMemoryPorts` + `createPlanStore` + `createOrchestrator` + `createReconciler` + `createInboxResolver`（真实核心，主题目录用一个最小的内存实现，可以放在 `web/src/host/`）。种子场景：导入一个 2 个 Feature、3 个任务的计划并批准，`runRound` 派发；主题 1 上报 blocked（进收件箱「受阻」）；时钟推进 6 分钟、主题 2 的会话保持不在跑，调 `reconcile({ dryRun: false })` 得到「投递后没开工」的状态询问；再推进 10 分钟对账一次得到「疑似停滞」。
2. 推送：`publisher` 的每条 `{ type: 'event' }` 经 `SimulatedEventStream.emit` 推给面板；`hello` 的 seq 用快照 seq（先拉快照再续传，协议第 6 节）。
3. 面板：`?demo=live` 时，计划页的收件箱来自本地投影（`projectEvents` 从快照起折叠后续事件，不在面板里另写一套状态），用 Claude 写的 `Inbox` 组件（`onResolve(itemId, actionId, note)` → 模拟 `POST /inbox/:itemId/resolve` → `resolver.resolve`）。条目由事件 `inbox.item_resolved` 移除，而不是只靠组件本地状态。
4. `e2e/live.spec.ts`：`?demo=live` 打开后收件箱有「受阻」和「疑似停滞」两项；回复受阻（写留言）后该项消失；对疑似停滞选「重新派发」后该项消失。不加截图基线（统一收件箱的基线已由 Claude 生成）。

## 约束

- 只拼现有组件；不改 `web/src/panel/inbox.tsx`、`web/src/shared/`、`src/`（核心有缺口写进交付说明）。
- `?demo=p1`、`?demo=p2` 和无参数时的行为与现有截图基线不变。
- 期望 `npm run check` 全绿、`npm run e2e` 全绿（linux 基线在云端生成；本机只跑 darwin）。

## 交付

## 评审
