---
id: T-0063
title: 迁回前整改：拆分超复杂度阈值的函数
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [src/core, web/src/panel, web/src/host, web/src/kit]
accept: [npm run check]
dependsOn: []
created: 2026-12-12
---

## 目标

`src/` 与 `web/src/` 里没有圈复杂度 > 20 或认知复杂度 > 15 的函数（现在 src/core 约 51 个、web/src 约 61 个）。这是迁回 dsh-cowork 的前置整改（见 [migration.md](../migration.md) 决定 C）。

度量命令（在仓库根目录运行；二进制与配置只读引用 dsh-cowork，不要改那个仓库）：

```bash
/Users/ray/Workspace/dsh-cowork/node_modules/.bin/fallow health --no-cache --format json -c /Users/ray/Workspace/dsh-cowork/.fallowrc.jsonc
```

看 `findings[].cyclomatic` / `cognitive`。只超 CRAP 的不在本单（随覆盖率处理）。

## 约束

- 纯重构：行为、文案、DOM 结构、testid、类名、样式都不变。
- 不改导出的类型、函数名和签名；拆出的辅助函数不导出（跨文件时放同目录的新文件，只导出必要的）。
- 不改 `src/protocol/`、`src/ports/`、`web/src/shared/`、`tests/`、`e2e/`、截图基线。规则用例期望值不变。
- 不用抑制注释、不改 fallow 配置或阈值来消掉告警。
- 不做 `work item` 改名（下一步单独做）。
- 不提交 git（沙箱外的 .git 由 Claude 处理），改动留在工作区。
- 分批做，每批后跑 `npm run check`。

## 验收

- 上面的度量命令里，`src/`、`web/src/` 超两项阈值的函数为 0；做不到的逐个列出函数与理由。
- `npm run check` 全绿（725 条）。
- `CI=1 npm run e2e` 全绿，包含截图比对（基线已放在本工作区）。沙箱里起不了浏览器就写明，由 Claude 跑。

## 交付

## 评审
