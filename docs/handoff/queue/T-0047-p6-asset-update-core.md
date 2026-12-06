---
id: T-0047
title: P6 补充核心：资料编辑（updateAsset / studio.asset_updated）
from: claude
to: claude
kind: task
phase: P6
status: open
writeSet: [src/core/studio.ts, tests/rules/studio-update.pending]
accept: [npm run check]
dependsOn: [T-0043]
created: 2026-12-06
---

## 目标

用户同意给资料卡加「编辑」（设计稿里的按钮）。协议已加：事件 `studio.asset_updated { asset }`、接口 `POST /studio/assets/:assetId/update`、错误码 `no_change`。补 `src/core/studio.ts` 里两处 NotImplementedError：

1. `projectStudioAssets` 的 `studio.asset_updated`（资料必须存在，整条替换）。
2. `createStudioCommands().updateAsset`（拒绝顺序 unknown_asset → empty_field → invalid_link → duplicate → no_change）。

规则在文件头第二、三条，用例 `tests/rules/studio-update.test.ts`。做完删 `studio-update.pending`，check 全绿、todo 0。

## 约束

- 同 T-0043。

## 交付

## 评审
