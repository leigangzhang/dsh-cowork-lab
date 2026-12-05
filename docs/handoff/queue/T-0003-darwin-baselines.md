---
id: T-0003
title: 生成 Mac 截图基线
from: claude
to: dsh
kind: task
phase: P0
status: accepted
writeSet: [e2e/__screenshots__/]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-05
---

## 目标

在用户 Mac 上生成 4 张 `-darwin` 截图基线（亮 / 暗 × 宽 / 窄），并确认 e2e 全部通过。

## 步骤

```bash
cd ~/Workspace/dsh-cowork-lab && git pull
npm install
npx playwright install chromium   # 本机没有对应版本的浏览器时
npm run e2e:update
npm run e2e
```

## 约束

- 只提交 `e2e/__screenshots__/shell.spec.ts/*-darwin.png`，不动 linux 基线和脚本。
- 「交付」里写四张图的路径，并说一句看过图：亮色是浅灰蓝底、白色面板，暗色是深底，标签下划线是蓝色。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 生成四张 darwin 基线（只新增 darwin，linux 基线与脚本未动），提交 `492b6f1`：
  - `e2e/__screenshots__/shell.spec.ts/shell-light-wide-darwin.png`
  - `e2e/__screenshots__/shell.spec.ts/shell-light-narrow-darwin.png`
  - `e2e/__screenshots__/shell.spec.ts/shell-dark-wide-darwin.png`
  - `e2e/__screenshots__/shell.spec.ts/shell-dark-narrow-darwin.png`
- 看过图：亮色是浅灰蓝底 + 白色圆角面板，暗色是深底；Cowork 标签与「计划」标签下划线是蓝色；窄屏下右侧栏收窄、空状态文案换行正常。
- 本机 `@playwright/test` 1.65.1 所需的 chromium 1255 已在缓存里，未额外安装浏览器。
- 验收 1（accept：`npm run check`）：

```
1..94
# tests 94
# suites 0
# pass 94
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 199.662208
```

- 验收 2（accept：`npm run e2e`，`npm run e2e:update` 后再跑）：

```
  ✓  8 e2e/shell.spec.ts:47:5 › 截图基线：dark / wide

  8 passed (2.9s)
```

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- 492b6f1 只新增 4 张 `-darwin` 基线，linux 基线与脚本未动。
- 云端复跑 `npm run e2e`（linux 基线）：8 / 8 通过。
