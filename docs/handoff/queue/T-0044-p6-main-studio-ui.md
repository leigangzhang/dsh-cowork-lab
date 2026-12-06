---
id: T-0044
title: P6 界面：左侧主区 Chat / Cowork，Cowork 为 Artifact 工作室
from: claude
to: dsh
kind: task
phase: P6
status: claimed
writeSet: [web/src/host/shell.tsx, web/src/host/host-sim.ts, web/src/main.tsx, web/src/panel/artifact-studio.tsx, web/src/panel/artifact-studio-styles.ts, web/src/panel/cowork-panel.tsx, web/src/panel/live.ts, web/src/styles.ts, e2e/studio.spec.ts, e2e/shell.spec.ts, e2e/__screenshots__/studio.spec.ts, e2e/__screenshots__/shell.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0043]
created: 2026-12-06
---

## 目标

照设计稿 `docs/design/p6/studio-and-activity.png` 的左半边做（右半边活动流是 T-0046）。用户原话：「Artifact Studio 放在左侧主区，活动记录（工作流）放在右侧的 Cowork 活动标签页」。

1. 宿主壳左侧主区：标题行「主会话 <项目名>」+ 下划线标签 Chat / Cowork。Chat 保留占位；Cowork = Artifact 工作室。`?main=cowork` 直接打开 Cowork（截图用），live 演示默认也可以开 Cowork。
2. 工作室（从右侧 Cowork 面板「工作项」标签挪出来，那个标签交给 T-0045）：
   - 标题「Artifact 工作室」+ `<N> 项 · <M> 项关联会话`（M = linked 为 true 的条数）；右上 网格 / 列表 切换、主按钮「+ 添加资料」。
   - 类别筛选 Chip：全部 / 报告 / 决策记录 / 工作项 / 输出 / 输入，带计数（决策记录暂时总是 0，决策记录模型未定）；来源筛选：全部 / 已关联会话 / 未绑定（按 linked）。
   - 卡片：上部按类别着色的缩略区（工作项沿用 T-0041 的三种缩略图；报告画三个节点连线；输出显示文件名；输入·上传显示扩展名；输入·链接显示「↗ 链接」），下部 `类别 · subtype` 小标签 + 时间（HH:MM）、标题、subtitle、操作链接。
   - 操作：工作项「查看」（右侧栏开标签，复用 openWorkItem）；报告「查看」（target 是 inbox → 右侧 Cowork 面板切到收件箱条目，plan → 切到计划）；资料「打开」（链接新窗口）/「预览」、「删除」（removeAsset，确认后删）。设计稿里资料的「编辑」协议里没有，先不做。
   - 列表视图：同样的条目，一行一条。
   - 底部提示「拖文件到这里即可上传为未绑定资料；规划器拆任务时可把它列入任务契约的输入。」；拖文件进来 → addAsset（role input、source upload、location `uploads/<文件名>`，原型不存文件内容）。
   - 「+ 添加资料」：小表单（角色 输入/输出、来源 链接/文件、标题、地址），错误按 StudioError 码给中文提示。
3. 数据：live.ts 接 `projectStudioAssets`、`studioEntries`、`createStudioCommands`（addAsset / removeAsset），种子数据补几条资料（至少一个链接、一个上传、一个输出），并给一份重规划提案，使六类里除决策记录都有卡片。
4. e2e：`studio.spec.ts` 改写（卡片类别齐、两组筛选、网格 / 列表、添加链接资料、删除、拖放上传、点工作项开右侧标签）；截图：默认 / 筛选 / 列表 / 空状态 × 亮暗 × 宽窄。`shell.spec.ts` 因左侧主区变化更新基线。

## 约束

- AGENTS.md 第 4 节：共享控件、`--cwk-*`、字重 ≤ 500、`--cwk-radius-*`。缩略区底色用已有 token，没有合适的就用中性底 + 有色描边，别写裸色值。
- 更新的旧基线在交付里逐个列出。

## 交付

## 评审
