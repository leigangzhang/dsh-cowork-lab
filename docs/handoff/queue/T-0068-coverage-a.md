---
id: T-0068
title: 行覆盖补齐 A
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [src/core/activity.ts, src/core/bus.ts, src/core/canvas-scene.ts, src/core/diagram-map.ts, src/core/dispatch-round.ts, src/core/document-projection.ts, src/core/document.ts, src/core/errors.ts, src/core/generated-docs.ts, src/core/inbox-resolve.ts, src/core/interjection.ts, src/core/orchestrator.ts, tests/core/activity-coverage.test.ts, tests/core/bus-coverage.test.ts, tests/core/canvas-scene-coverage.test.ts, tests/core/diagram-map-coverage.test.ts, tests/core/dispatch-round-coverage.test.ts, tests/core/document-projection-coverage.test.ts, tests/core/document-coverage.test.ts, tests/core/errors-coverage.test.ts, tests/core/generated-docs-coverage.test.ts, tests/core/inbox-resolve-coverage.test.ts, tests/core/interjection-coverage.test.ts, tests/core/orchestrator-coverage.test.ts]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 3 项：下列文件行覆盖到 100%，够不到的代码若是死代码就删掉。

`src/core/activity.ts`, `src/core/bus.ts`, `src/core/canvas-scene.ts`, `src/core/diagram-map.ts`, `src/core/dispatch-round.ts`, `src/core/document-projection.ts`, `src/core/document.ts`, `src/core/errors.ts`, `src/core/generated-docs.ts`, `src/core/inbox-resolve.ts`, `src/core/interjection.ts`, `src/core/orchestrator.ts`

度量（仓库根目录）：

```bash
node --test --experimental-test-coverage --test-coverage-include='src/core/**' "tests/**/*.test.ts"
```

## 约束

- 新用例放 `tests/core/<模块名>-coverage.test.ts`；不改、不删、不跳过已有用例，`tests/rules/` 不动。
- 断言要检查可观察的行为（返回值、事件、错误码），不能只为执行到那一行而调用；之后会对这些文件跑变异测试。
- 期望值依据源码文件头的规则；发现实现与规则不符时停下写明，不改期望去迁就实现。
- 删死代码时写明为什么到不了；不改导出的类型与签名。
- 只改本单列出的源文件与自己的新测试文件；另一张单同时在改别的文件。
- 不提交 git。

## 验收

- 列出的文件行覆盖 100%。
- `npm run check` 全绿。

## 交付

## 评审
