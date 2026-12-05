---
id: T-0021
title: 收件箱 darwin 截图基线（统一收件箱）
from: claude
to: dsh
kind: task
phase: P2
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 基线：`inbox.spec.ts` 更新 6 张既有 darwin 基线（`inbox-collapsed-{light,dark}-narrow-darwin.png`、`inbox-expanded-{light,dark}-{wide,narrow}-darwin.png`）；`inbox-unified.spec.ts` 新增 8 张 darwin 基线（`inbox-unified-{collapsed,expanded}-{light,dark}-{wide,narrow}-darwin.png`）。提交 `d964d7d`。
- 验收（accept：`npm run e2e`）：

```text
  46 passed (2.4s)
```

  包含两份 inbox spec 的 24 个用例；`npm run check` 同时为 367 条 / 367 通过 / 0 失败 / 0 todo。
- 截图检查：看了 `inbox-unified-expanded-light-narrow-darwin.png` 与对应的 linux 基线；受阻项展开后留言框、主操作「回复」与「取消任务」的位置和 linux 版一致，行首为「告警」，1024 窄屏没有撑出面板。
- diff 摘要：只新增 / 更新 `e2e/__screenshots__/inbox.spec.ts/` 与 `e2e/__screenshots__/inbox-unified.spec.ts/` 下的 `-darwin.png`；未动 linux 基线、e2e 脚本和组件。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 4 轮。只新增 / 更新 14 张 `-darwin.png`；看了 `inbox-unified-expanded-light-narrow-darwin.png`，留言框与按钮位置与 linux 一致。
- 云端复跑：check 367 / 367 通过、0 todo；e2e 46 / 46。
