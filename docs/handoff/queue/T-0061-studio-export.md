---
id: T-0061
title: 实现图表与画布导出进工作室、素材库
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [src/core/studio-export.ts, tests/rules/studio-export.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/studio-export.ts` 文件头的规则实现 `exportLocation`、`createExportCommand`、`assetLibrary`（协议 1.9.0：`POST /work-items/:workItemId/export`、`GET /studio/library`）。可以用 `projectWorkItems`、`projectStudioAssets` 和 `markdown-tools.ts` 的 `imageMarkdown`。用例：`tests/rules/studio-export.test.ts`。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts`（期望值和选项都不改，不加 skip）；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。T-0061、T-0062 按顺序在同一分支上做，每张一个提交。T-0061 用到 `imageMarkdown`，先做 T-0062 也可以。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 不要推 main。

## 交付

## 评审
