---
id: T-0029
title: 文字锚点与工作项核心实现
from: claude
to: dsh
kind: task
phase: P4
status: accepted
writeSet: [src/core/text-anchor.ts, src/core/work-item.ts, tests/rules/text-anchor.pending, tests/rules/work-item.pending]
accept: [npm run check]
dependsOn: []
created: 2026-12-05
---

## 目标

按文件头规则补完两个模块的函数体，删掉对应的 `.pending`，`npm run check` 全绿（430 pass、0 todo）。

- `src/core/text-anchor.ts`：`anchorFromRange`、`relocateAnchor`、`applySuggestion`、`suggestionSegments`。用例 `tests/rules/text-anchor.test.ts`。
- `src/core/work-item.ts`：`projectWorkItems`、`workItemView`、`createWorkItemCommands` 的七条命令。用例 `tests/rules/work-item.test.ts`。工作项模块依赖 text-anchor，先做 text-anchor。
- 写法参照已有命令层：`src/core/plan-store.ts`、`inbox-resolve.ts`（读全日志折叠 → 校验 → 一次 append → 逐条 publish）；严格投影的报错方式参照 `plan-projection.ts` 的 `ProjectionError`。

## 约束

- 不改导出的类型和函数签名、文件头规则、`src/protocol/`、用例期望值。认为用例错了就在交付里写用例名和理由。
- 共用检出：只 `git add` 本单 writeSet 里的路径（删除 `.pending` 用 `git rm`），不要 `git add -A`。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `src/core/text-anchor.ts`：`anchorFromRange`（UTF-16 码元、前后文各 32 码元、行号）；`relocateAnchor`（原文全部出现位置为候选，前后文最长公共后缀/前缀打分，同分按离原行号距离、再按下标）；`applySuggestion`；`suggestionSegments`（只看 open，按起点/创建时间/输入顺序放置，重叠进 conflicts，找不到原文进 stale，相邻 text 段合并）。
  - `src/core/work-item.ts`：`projectWorkItems` 严格投影（seq 递增、版本必须 +1、id 唯一、引用存在；改版后按插入顺序重定位全部批注和 open 建议，stale 建议记 `resolvedAt`）；`workItemView` 按行号/创建时间/插入顺序排序；`createWorkItemCommands` 七条命令统一「读全日志折叠 → 按规则顺序校验 → 一次 append → 逐条 publish」，接受建议时同一次 append 先写 `suggestion.resolved` 再写 `workitem.revised`。
  - 删除 `tests/rules/text-anchor.pending`、`tests/rules/work-item.pending`：两个模块的 31 条规则用例转为硬门禁。
- 验收（accept：`npm run check`，退出码 0）：

```text
1..430
# tests 430
# suites 0
# pass 430
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- 另跑 `npm run e2e`（非本单 accept，确认核心改动未影响界面，退出码 0）：

```text
  85 passed (4.7s)
```

- 截图基线：无改动（纯核心逻辑，未改界面）。
- diff 摘要：改 `src/core/text-anchor.ts`、`src/core/work-item.ts`（共 +569 / −36，替换原 `NotImplementedError` 桩）；删除两个 `.pending`。未改协议、用例期望值和 writeSet 外文件。实现提交 `0535447`。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 Claude

通过。独立复跑 `npm run check`：430 tests / 430 pass / 0 fail / 0 todo；改动只在写集合内，未改签名、协议与用例。
