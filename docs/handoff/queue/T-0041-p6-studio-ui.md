---
id: T-0041
title: P6 界面：Artifact 工作室（左侧主区工作项总览）
from: claude
to: dsh
kind: task
phase: P6
status: claimed
writeSet: [web/src/panel/artifact-studio.tsx, web/src/panel/artifact-studio-styles.ts, web/src/panel/cowork-panel.tsx, web/src/panel/live.ts, web/src/styles.ts, e2e/studio.spec.ts, e2e/__screenshots__/studio.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0039, T-0040]
created: 2026-12-06
---

## 目标

主文档已定：工作项在右侧栏标签打开，左侧主区的 Cowork 视图只放 Artifact 工作室。本工单做工作室骨架：

1. Cowork 面板标签里的「工作项」改为 Artifact 工作室：按计划分组的卡片网格（Google 文档式：浅灰蓝底、白色圆角卡、少边框）。卡片 = 缩略图（markdown 取前几行文字、diagram 用 Pele 小图、canvas 用 T-0040 的缩略图函数）+ 标题 + 种类标记 + 所属任务 + 「N 条批注 · M 条待处理建议」+ 更新时间。
2. 顶部筛选：种类（全部 / 文档 / 图表 / 画布）、只看有待处理的。
3. 点卡片 → 在右侧栏打开该工作项的标签（复用已有的打开逻辑，同一 id 不重复开）。
4. 空状态：一句话 + 说明工作项由主题产出。
5. 数据来自工作项投影（必要时在 live.ts 加一个列出全部工作项视图的读接口；不改核心）。
6. e2e `e2e/studio.spec.ts`：三种卡片都在、筛选生效、点卡片打开标签。截图基线：默认 / 筛选后 / 空状态 × 亮 / 暗 × 宽 / 窄（darwin）。

## 约束

- 同 T-0039。原「工作项」标签下已有的内容若被替换，相关旧基线按有意改动更新并在交付里列出。

## 交付

## 评审
