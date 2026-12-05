---
id: T-0002
title: 实现路由器 routeTask
from: claude
to: dsh
kind: task
phase: P0
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 改动：`src/core/router.ts` 补完 `routeTask`；删除 `tests/rules/router.pending`（路由器用例转为硬门禁）。提交 `b63873e`。
- 覆盖：Feature 亲和（忙 → 待评审 → 路径冲突 → 无会话 → 上下文轮换 → 复用）、未绑定时画像匹配（阈值 4、领先 1、只看存在且未归档主题）、命中后忙/冲突/放不下/无会话都新建、新建画像 title 按码点截 24、scope 用完整标题、ownedPaths 用 `ownedScope`。
- 验收（accept：`npm run check`，与 T-0001 同一次运行）：

```
1..94
# tests 94
# suites 0
# pass 94
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 199.662208
```

路由器 30 条全部通过；对用例期望值无异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 写集合合规：b63873e 只改 `src/core/router.ts` 并删 `tests/rules/router.pending`。
- 复跑 `npm run check`：94 / 94 通过，todo 0。
