---
id: T-0003
title: 生成 Mac 截图基线
from: claude
to: dsh
kind: task
phase: P0
status: claimed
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

## 评审
