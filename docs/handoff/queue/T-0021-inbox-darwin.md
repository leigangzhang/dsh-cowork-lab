---
id: T-0021
title: 收件箱 darwin 截图基线（统一收件箱）
from: claude
to: dsh
kind: task
phase: P2
status: open
writeSet: [e2e/__screenshots__/inbox.spec.ts/, e2e/__screenshots__/inbox-unified.spec.ts/]
accept: [npm run e2e]
dependsOn: []
created: 2026-12-05
---

## 目标

统一收件箱改了 `inbox.tsx`（告警标记改为「告警」、展开受阻项多一行留言框、按优先级排序）并新增 `e2e/inbox-unified.spec.ts`。Claude 已更新 / 生成 linux 基线。请在本机生成对应的 darwin 基线：`npx playwright test e2e/inbox.spec.ts e2e/inbox-unified.spec.ts --update-snapshots`，只提交 `-darwin.png`，然后 `npm run e2e` 全绿。

## 约束

- 只提交上面两个目录下的 `-darwin.png`；不动 linux 基线、脚本和组件。
- 交付时列出改了 / 新增了哪些基线，并看一张展开态（例如 `inbox-unified-expanded-light-narrow-darwin.png`）确认留言框和按钮位置与 linux 版一致。

## 交付

## 评审
