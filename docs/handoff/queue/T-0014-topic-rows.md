---
id: T-0014
title: 主题标签页：主题行加任务号，并补 P1 界面的 darwin 基线
from: claude
to: dsh
kind: task
phase: P1
status: open
writeSet: [web/src/panel/topic-list.tsx, web/src/panel/cowork-panel.tsx, web/src/kit/kit-styles.ts, e2e/topics.spec.ts, e2e/__screenshots__/topics.spec.ts/, e2e/__screenshots__/inbox.spec.ts/]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-05
---

## 目标

1. 新建 `web/src/panel/topic-list.tsx`：「主题」标签页在 `?demo=p1` 时列出 `P1_DEMO.topics`（`web/src/panel/demo.ts`），一行一个主题：标题、当前任务号与任务标题（空闲时显示「空闲」）、状态标记（running / idle / blocked 用 `Chip` 的 ok / neutral / danger）、上下文用量（如「412k」）。没有演示数据时保持现在的空状态。
2. 在 `cowork-panel.tsx` 的主题标签页接上它（照计划标签页接 `Inbox` 的写法）。
3. 新增 `e2e/topics.spec.ts`：行数、任务号、空闲行文案，加亮 / 暗 × 宽 / 窄 4 张 linux 与 darwin 基线（`npx playwright test e2e/topics.spec.ts --update-snapshots`）。
4. 为 Claude 已写的 `e2e/inbox.spec.ts` 生成 darwin 基线（8 张，只新增 darwin，不动 linux 和 spec）。

## 约束

- 只拼共享控件与 `kit-styles.ts` 的 `cwl-*` 类；样式加在 `kit-styles.ts` 末尾，类名用 `cwl-topic-*`。颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 `var(--cwk-radius-*)`。
- 行要能截断：标题和任务标题超长时省略号，不撑宽面板（参考 `cwl-inbox-title` 的 `min-width: 0` 写法）。
- 不改 `inbox.tsx`、`demo.ts`、`web/src/shared/`。
- linux 基线如果在 Mac 上生成不了就只交 darwin，在交付里说明，Claude 补 linux。
- 交付附 `npm run check`、`npm run e2e` 尾部与新增基线路径；看一遍截图，确认亮色不发暗、行不撑宽。

## 交付

## 评审
