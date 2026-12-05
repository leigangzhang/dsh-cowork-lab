---
id: T-0014
title: 主题标签页：主题行加任务号，并补 P1 界面的 darwin 基线
from: claude
to: dsh
kind: task
phase: P1
status: accepted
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

### 2026-12-05 第 1 轮（dsh）

- 改动：新建 `web/src/panel/topic-list.tsx`（`TopicList`）；`web/src/panel/cowork-panel.tsx` 在主题标签页接入；`web/src/kit/kit-styles.ts` 末尾加 `cwl-topic-*` 样式。实现提交 `3afe682`。
- 覆盖：`?demo=p1` 的主题页一行一个主题，显示标题、当前任务号与标题（空闲为「空闲」）、状态 chip（running / idle / blocked → ok / neutral / danger）、上下文用量（`412k` / `96k`）；标题和任务标题用 `min-width: 0` + ellipsis 截断；主题页有演示数据时列表替换空状态，无演示数据时保持「还没有主题。」。新增 `e2e/topics.spec.ts`：行数与任务号、空闲行文案、无演示数据的空状态，加亮 / 暗 × 宽 / 窄 4 张 darwin 基线。
- 验收（accept：`npm run check`）：

```
1..225
# tests 225
# suites 0
# pass 225
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- 验收（accept：`npm run e2e`）：

```
  34 passed (2.3s)
```

- 新增基线（darwin，12 张）：
  - `e2e/__screenshots__/topics.spec.ts/topics-light-wide-darwin.png`
  - `e2e/__screenshots__/topics.spec.ts/topics-light-narrow-darwin.png`
  - `e2e/__screenshots__/topics.spec.ts/topics-dark-wide-darwin.png`
  - `e2e/__screenshots__/topics.spec.ts/topics-dark-narrow-darwin.png`
  - `e2e/__screenshots__/inbox.spec.ts/inbox-collapsed-{light,dark}-{wide,narrow}-darwin.png`
  - `e2e/__screenshots__/inbox.spec.ts/inbox-expanded-{light,dark}-{wide,narrow}-darwin.png`
- 截图检查：看了 topics 的亮 / 暗 × 宽 / 窄 4 张与 inbox 的新 darwin 基线；亮色不发暗，1024 窄屏行仍在面板内、长文本省略，暗色对比正常。linux 基线未生成（Mac 上跑不出 linux 基线），留给 Claude。
- diff 摘要：改 `web/src/panel/`、`web/src/kit/`、`e2e/` 与 12 张 darwin 基线；未改 `inbox.tsx`、`demo.ts`、`web/src/shared/`、`docs/protocol.md`、协议或核心。
- 备注：计划页（`Inbox` + 空状态）沿用 Claude 已提交的 linux 基线里的呈现，本次不动；主题页按工单要求在有演示数据时用列表替换空状态。空闲行任务位与状态 chip 都显示「空闲」，若嫌重复可去掉其一（需同步改 spec 与基线）。
- 协议缺口 / 用例异议：无。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 4 轮（会话 0a20c13f 的第 3 轮，约 4 分钟）。写集合合规。
- Claude 补了 topics 的 4 张 linux 基线并看过；复跑 `npm run check` 225 / 225、`npm run e2e`（linux）34 / 34。
- 空闲行「空闲」出现两次（任务位与状态标记）：留到 P2 收件箱统一时一起改，不单开工单。
