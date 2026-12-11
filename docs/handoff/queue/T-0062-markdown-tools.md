---
id: T-0062
title: 实现 Markdown 编辑工具
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/markdown-tools.ts, tests/rules/markdown-tools.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/markdown-tools.ts` 文件头的规则实现 `markdownOutline`、`toggleTaskItem`、`markdownTable`、`imageMarkdown`（协议 1.9.0，目录、复选框、表格网格、正文内嵌图）。用例：`tests/rules/markdown-tools.test.ts`。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts`（期望值和选项都不改，不加 skip）；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。T-0061、T-0062 按顺序在同一分支上做，每张一个提交。T-0061 用到 `imageMarkdown`，先做 T-0062 也可以。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 不要推 main。

## 交付

### 2026-12-11 第 1 轮（DSH，dsh/p8c）

- 实现：`markdownOutline`（块外 ATX 标题、结尾 # 清理、slug 去重/兜底）、`toggleTaskItem`（只切块外任务项，保留 \r）、`markdownTable`（补齐列、转义、对齐）、`imageMarkdown`（alt 转义、尖括号 URL）。
- 分支：`dsh/p8c`。提交：本工单提交，提交信息含 `T-0062`（`git log --grep T-0062`）。
- `npm run check`：exit 0；`# tests 712` / `# pass 709` / `# fail 0` / `# skipped 0` / `# todo 3`。本轮只含 T-0062；todo 为 T-0061 的 `.pending`。
- diff 摘要：`src/core/markdown-tools.ts` 补四个实现；删除 `tests/rules/markdown-tools.pending`。未改导出类型/签名、`src/protocol/`、用例。
- 用例异议：无。协议缺口：无。

## 评审

云端 Claude 2026-12-11：对照文件头规则读过实现，写集合未越界；合并后独立跑 `npm run check` 全过。验收通过。
