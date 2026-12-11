---
id: T-0054
title: 实现运行态 runtimeView
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core/runtime-view.ts, tests/rules/runtime-view.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-11
---

## 目标

按 `src/core/runtime-view.ts` 文件头的规则实现 `runtimeView` 与 `runtimeChanged`（协议 1.7.0 的 `RuntimeView`，主题页、列表上下文列、DAG 会话状态、运行总览健康都用它）。用例：`tests/rules/runtime-view.test.ts`。

## 约束

- 守 AGENTS.md 第 1–3 节：只填函数体，不改导出的类型和函数签名，不改 `src/protocol/`、`tests/rules/*.test.ts` 的期望值；补完删掉对应 `.pending`，`npm run check` 全绿。
- 只改 writeSet 里的文件（加本工单）。三张工单（T-0054..T-0056）并行，writeSet 不重叠。
- 用例期望值有异议：在「交付」写用例名和理由，不改用例。协议不够用：另开 `protocol-gap` 工单，不绕过。
- 在分支 `dsh/<工单号>` 上做，推到远程，交付里写分支名与提交号；不要推 main。

## 交付

### 2026-12-11 第 1 轮（DSH，dsh/p8）

- 实现：`runtimeView`（主题行、分组与排序、health、maxContext、rotations）与 `runtimeChanged`（除 at、seq 外深比较）。
- 分支：`dsh/p8`。提交：本工单提交，提交信息含 `T-0054`（`git log --grep T-0054`）。
- `npm run check`：exit 0；`# tests 684` / `# pass 669` / `# fail 0` / `# todo 15`。本轮只含 T-0054；T-0055 的改动暂时移出工作区，todo 为其余未实现模块的 `.pending`。
- diff 摘要：`src/core/runtime-view.ts` 补函数体（+308 行附近）；删除 `tests/rules/runtime-view.pending`。未改导出类型与函数签名、`src/protocol/`、用例期望值。
- 用例异议：无。协议缺口：无。

## 评审

云端 Claude 2026-12-11：逐条对照文件头规则读过实现，合并 T-0056 后独立跑 `npm run check`：684 / pass 684 / fail 0。验收通过。
