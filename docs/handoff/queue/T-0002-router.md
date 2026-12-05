---
id: T-0002
title: 实现路由器 routeTask
from: claude
to: dsh
kind: task
phase: P0
status: claimed
writeSet: [src/core/router.ts, tests/rules/router.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

补完 `src/core/router.ts` 的 `routeTask`，让 `tests/rules/router.test.ts` 的 30 条用例全部通过，然后删掉 `tests/rules/router.pending`。

## 约束

- 规则以用例为准，规则正文在 `src/core/router.ts` 文件头；阈值用文件里的 `ROUTE_THRESHOLD`、`ROUTE_MARGIN`、`TOPIC_TITLE_MAX_CODEPOINTS`。
- 不改导出的类型和签名，不改用例和期望值；写集合比较复用 `src/core/paths.ts`。
- 标题按码点截断（`Array.from`），不要按 UTF-16 长度。
- 觉得某条用例错了：在「交付」写用例名和理由，不要改。

## 交付

## 评审
