---
id: T-0061
title: 实现图表与画布导出进工作室、素材库
from: claude
to: dsh
kind: task
phase: P8
status: accepted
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

### 2026-12-11 第 1 轮（DSH，dsh/p8c）

- 实现：`exportLocation`（`exports/<文件名>-r<版本>.<格式>`）、`createExportCommand.exportWorkItem`（unknown_item → not_exportable → unsupported_format → 同版同格式 duplicate → 位置冲突 duplicate → 写 `studio.asset_added` 并推送）、`assetLibrary`（按图片扩展名挑资料、去查询串判扩展名、带 `imageMarkdown`、按时间降序）。
- 分支：`dsh/p8c`。提交：本工单提交，提交信息含 `T-0061`（`git log --grep T-0061`）。
- `npm run check`：exit 0；`# tests 712` / `# pass 712` / `# fail 0` / `# skipped 0` / `# todo 0`（T-0062 已提交）。
- diff 摘要：`src/core/studio-export.ts` 补三个实现；删除 `tests/rules/studio-export.pending`。复用 `projectWorkItems`、`projectStudioAssets` 与 `imageMarkdown`，未改导出类型/签名、`src/protocol/`、用例。
- 用例异议：无。协议缺口：无。

## 评审

云端 Claude 2026-12-11：对照文件头规则读过实现，写集合未越界；合并后独立跑 `npm run check` 全过。验收通过。
