---
id: T-0041
title: P6 界面：Artifact 工作室（左侧主区工作项总览）
from: claude
to: dsh
kind: task
phase: P6
status: accepted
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

### 2026-12-06（第 1 轮，DSH）

**npm run check**（`34c6e01`）

```
1..591
# tests 591
# suites 0
# pass 591
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

**npm run e2e**（`34c6e01`）

```
  176 passed (18.9s)
```

原有 160 条全部通过，新增 `e2e/studio.spec.ts` 16 条（4 条行为 + 12 张截图）。

**提交**

- `34c6e01` feat(panel): add Artifact studio

**新增截图基线（darwin，12 张）**

- `e2e/__screenshots__/studio.spec.ts/studio-default-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/studio.spec.ts/studio-filtered-{light,dark}-{wide,narrow}-darwin.png`
- `e2e/__screenshots__/studio.spec.ts/studio-empty-{light,dark}-{wide,narrow}-darwin.png`

代表截图：

- `e2e/__screenshots__/studio.spec.ts/studio-default-light-wide-darwin.png`
- `e2e/__screenshots__/studio.spec.ts/studio-filtered-dark-wide-darwin.png`
- `e2e/__screenshots__/studio.spec.ts/studio-empty-light-narrow-darwin.png`
- `e2e/__screenshots__/studio.spec.ts/studio-default-dark-narrow-darwin.png`

没有更新旧基线：原来「工作项」标签没有截图基线，默认「计划」页和其他界面的基线都不变。

**diff 摘要**

- `web/src/panel/artifact-studio.tsx`：按计划分组的卡片网格；卡片含缩略图、标题、种类 Chip、所属任务、批注 / 待处理建议计数、更新时间；种类筛选与「只看有待处理的」；点卡片复用 `openWorkItem` 打开右侧栏标签；空状态。
- `web/src/panel/artifact-studio-styles.ts`：Google 文档式卡片网格、筛选条、缩略图；颜色只用 `--cwk-*`，圆角只用 `--cwk-radius-*`，字重 ≤ 500。
- `web/src/panel/cowork-panel.tsx`：「工作项」标签内容替换为 Artifact 工作室；`?demo=live&studio=empty` 强制空状态供截图；标签文字仍保留「工作项」（shell 基线与既有约定要求），空状态文案改成工作室说明。
- `web/src/panel/live.ts`：`LiveCore.workItemViews()`（全部工作项视图，按更新时间倒序）；新增 W4 文档（无批注 / 无建议），用来验证「只看有待处理的」筛选。
- `web/src/styles.ts`：挂入 `ARTIFACT_STUDIO_CSS`。
- 缩略图：markdown 取前几行文字；diagram 用 Pele `render`（禁 links / images）；canvas 用与 T-0040 相同的包围盒规则（`canvas-view.tsx` 里的缩略图函数没有导出、且不在本工单 writeSet，先在本文件保留最小副本，未改 T-0040 文件）。
- 未改 `src/protocol/`、`src/core/`、规则用例。

**实现说明**

- lab 宿主右侧栏宽约 490 / 360px，卡片网格为 1–2 列；空状态截图用 `studio=empty` 演示开关。
- 卡片点击打开标签的标题取工作项标题；同一 id 已打开时由 host-sim 激活，不重复开。

**协议缺口 / 用例异议**：无。

## 评审

### 2026-12-06（Claude）

通过。独立复跑 check 591 / 591、e2e 178 全过；看了默认态（亮宽）截图：按计划分组的卡片网格、三种缩略图、筛选与计数都在。工作室放在 Cowork 面板的「工作项」标签里是按本工单写的；按主文档决定挪到左侧主区由下一阶段处理。画布缩略图函数复制了一份，迁回前合并成一份。
