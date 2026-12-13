---
id: T-0069
title: 行覆盖补齐 B
from: claude
to: dsh
kind: task
phase: P8
status: open
writeSet: [src/core/plan-patch.ts, src/core/plan-projection.ts, src/core/plan-propose.ts, src/core/plan-store.ts, src/core/plan-submit.ts, src/core/plan-timeline.ts, src/core/plan-tool.ts, src/core/plan-validate.ts, src/core/policy-check.ts, src/core/project-memory.ts, src/core/reconcile.ts, src/core/run-params.ts, src/core/scheduler.ts, src/core/session-inspect.ts, src/core/text-anchor.ts, tests/core/plan-patch-coverage.test.ts, tests/core/plan-projection-coverage.test.ts, tests/core/plan-propose-coverage.test.ts, tests/core/plan-store-coverage.test.ts, tests/core/plan-submit-coverage.test.ts, tests/core/plan-timeline-coverage.test.ts, tests/core/plan-tool-coverage.test.ts, tests/core/plan-validate-coverage.test.ts, tests/core/policy-check-coverage.test.ts, tests/core/project-memory-coverage.test.ts, tests/core/reconcile-coverage.test.ts, tests/core/run-params-coverage.test.ts, tests/core/scheduler-coverage.test.ts, tests/core/session-inspect-coverage.test.ts, tests/core/text-anchor-coverage.test.ts]
accept: [npm run check]
dependsOn: []
created: 2026-12-13
---

## 目标

V0.6 §4.5 第 3 项：下列文件行覆盖到 100%，够不到的代码若是死代码就删掉。

`src/core/plan-patch.ts`, `src/core/plan-projection.ts`, `src/core/plan-propose.ts`, `src/core/plan-store.ts`, `src/core/plan-submit.ts`, `src/core/plan-timeline.ts`, `src/core/plan-tool.ts`, `src/core/plan-validate.ts`, `src/core/policy-check.ts`, `src/core/project-memory.ts`, `src/core/reconcile.ts`, `src/core/run-params.ts`, `src/core/scheduler.ts`, `src/core/session-inspect.ts`, `src/core/text-anchor.ts`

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
