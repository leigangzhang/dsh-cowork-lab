---
id: T-0053
title: 工作室卡片按类型给动作
from: claude
to: dsh
kind: task
phase: P7
status: claimed
writeSet: [web/src/panel/artifact-studio.tsx, web/src/panel/artifact-studio-styles.ts, e2e/studio.spec.ts, e2e/__screenshots__/studio.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

设计稿「Artifact 工作室」里卡片底部的动作按类型不同，现在工作项卡只有「查看」：

1. 工作项卡：查看 + 「打开来源」（有 taskId 时：在右侧 Cowork 面板切到计划并选中该任务，用现有的面板切换 / 选中入口；没有现成入口就只做「查看」并在交付里说明缺什么）。
2. 决策记录卡：查看 + 「项目记忆」（切到右侧「项目记忆」标签）。
3. 报告卡：查看 + 打开来源。输出卡：预览 / 下载 / 删除（下载 = 打开资料地址）。输入卡保持 查看 / 编辑 / 删除；链接类为 打开 / 编辑 / 删除。
4. 卡片右上的时间、类别标签不变。
5. e2e：各类卡片的动作文字与点击结果；截图更新 默认 × 亮暗 × 宽窄。

如果切右侧标签需要改 `cowork-panel.tsx` 或 `live.ts`，不要改，写进交付说明，Claude 来接。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

## 评审
