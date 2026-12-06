---
id: T-0048
title: P6 界面：资料卡「编辑」
from: claude
to: claude
kind: task
phase: P6
status: accepted
writeSet: [web/src/panel/artifact-studio.tsx, web/src/panel/artifact-studio-styles.ts, web/src/panel/live.ts, e2e/studio.spec.ts, e2e/__screenshots__/studio.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: [T-0044, T-0045, T-0046, T-0047]
created: 2026-12-06
---

## 目标

工作室里输入 / 输出资料卡加「编辑」（设计稿 `docs/design/p6/studio-and-activity.png` 资料卡的「查看 / 编辑 / 删除」）：

1. 点「编辑」在卡片上就地展开小表单（角色 输入 / 输出、标题、地址），复用 T-0044「+ 添加资料」表单的控件；保存 → live.ts 的 `updateAsset`（接 `createStudioCommands().updateAsset`），取消收起。
2. 错误按 StudioError 码给中文提示（no_change 提示「没有改动」）。
3. e2e：编辑标题后卡片更新、改角色后切换到对应类别、链接改成非 http 地址报错；截图加「编辑中」× 亮暗 × 宽窄。

## 约束

- 同 T-0044。

## 交付

### 2026-12-06（Claude，云端）

Claude（云端）自写自验。

- `artifact-studio.tsx`：资料卡加「编辑」，卡片上就地展开一列表单（角色 输入 / 输出、标题、地址），保存走 `studioCommands.updateAsset`，取消收起；改角色时如果停在旧类别就跟到新类别；错误码中文提示加 `no_change`「没有改动。」。
- e2e `studio.spec.ts`：改标题、没改动、改角色跟类别、非 http 链接报错与取消；截图「编辑中」× 亮暗 × 宽窄。

check 618/618、todo 0；e2e 228 全过（linux）。darwin 基线待本机更新。

## 评审

### 2026-12-06（Claude）

通过（P7 起全部由 Claude 写，自写自验）。
