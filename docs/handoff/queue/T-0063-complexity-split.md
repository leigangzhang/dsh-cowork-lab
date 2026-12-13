---
id: T-0063
title: 复杂度拆分 A：src/core
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [src/core]
accept: [npm run check]
dependsOn: []
created: 2026-12-12
---

## 目标

`src/core/` 里没有圈复杂度 > 20 或认知复杂度 > 15 的函数（约 51 个）。 这是迁回 dsh-cowork 的前置整改（见 [migration.md](../migration.md) 决定 C）。三张单（T-0063、T-0065、T-0066）并行，各只改自己写集合里的文件；新拆出的文件用写集合内原文件名做前缀。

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

- 上面的度量命令里，超两项阈值的函数在本单写集合内为 0；做不到的逐个列出函数与理由。
- `npm run check` 全绿（725 条）。
- `CI=1 npm run e2e` 全绿，包含截图比对（基线已放在本工作区）。端口 4173 固定，被另外两张单占用时等一会儿重试，不要结束别人的进程。沙箱里起不了浏览器就写明，由 Claude 跑。

## 交付

### 2026-12-12 · DSH（第 1 轮）

结论：本单验收项全部满足，`status: accepted`。只改了 `src/core/`，未提交 git，改动留在工作区。

#### 度量前后对比

命令（仓库根目录，只读引用 dsh-cowork 的二进制与配置）：

```bash
/Users/ray/Workspace/dsh-cowork/node_modules/.bin/fallow health --no-cache --format json -c /Users/ray/Workspace/dsh-cowork/.fallowrc.jsonc
```

口径：只看 `findings[]` 里 `path` 以 `src/core/` 开头、且 `cyclomatic > 20 || cognitive > 15` 的函数。命令 exit 1 是仓库级 gate 既有告警触发，与写集合无关。

- 改前：**51 个**函数超阈值，分布在 **32 个**文件；最大的几个：`plan-projection.ts projectEvents` 93/123、`plan-patch.ts planPatch` 80/160、`activity.ts activityEntries` 77/115、`inbox-resolve.ts resolve` 63/88、`plan-timeline.ts planTimeline` 62/103。
- 改后：写集合内超阈值函数 **0 个**。`src/core` 还剩 34 条 finding，全部 `exceeded: "crap"`（按工单「只超 CRAP 的不在本单」不处理）。

| 文件 | 改前超阈值函数 | 改后 |
|---|---:|---:|
| src/core/activity.ts | 1 | 0 |
| src/core/bus.ts | 1 | 0 |
| src/core/canvas-scene.ts | 3 | 0 |
| src/core/decision.ts | 1 | 0 |
| src/core/diagram-map.ts | 3 | 0 |
| src/core/documents.ts | 1 | 0 |
| src/core/inbox-resolve.ts | 1 | 0 |
| src/core/interjection.ts | 2 | 0 |
| src/core/merge-flow.ts | 1 | 0 |
| src/core/merge-permit.ts | 1 | 0 |
| src/core/notifications.ts | 1 | 0 |
| src/core/orchestrator.ts | 1 | 0 |
| src/core/plan-observe.ts | 4 | 0 |
| src/core/plan-patch.ts | 1 | 0 |
| src/core/plan-projection.ts | 1 | 0 |
| src/core/plan-submit.ts | 1 | 0 |
| src/core/plan-timeline.ts | 2 | 0 |
| src/core/plan-tool.ts | 1 | 0 |
| src/core/plan-validate.ts | 2 | 0 |
| src/core/policy-check.ts | 3 | 0 |
| src/core/project-memory.ts | 3 | 0 |
| src/core/reconcile.ts | 2 | 0 |
| src/core/router.ts | 1 | 0 |
| src/core/run-params.ts | 1 | 0 |
| src/core/runtime-view.ts | 2 | 0 |
| src/core/scheduler.ts | 1 | 0 |
| src/core/session-inspect.ts | 2 | 0 |
| src/core/studio.ts | 1 | 0 |
| src/core/task-report.ts | 1 | 0 |
| src/core/text-anchor.ts | 1 | 0 |
| src/core/watchdog.ts | 2 | 0 |
| src/core/work-item.ts | 2 | 0 |
| **合计** | **51** | **0** |

新拆出的辅助函数也逐个查过，均不超过 20/15（最大值 `planTimeline` 拆出的函数 11/15，其余更低）。

#### `npm run check` 尾部（exit 0）

```text
1..725
# tests 725
# suites 0
# pass 725
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1791.826167
```

#### `CI=1 npm run e2e` 尾部（exit 0，包含截图比对）

```text
  ✓  299 e2e/work-item-tab.spec.ts:68:5 › 截图基线：工作项标签 / dark / narrow (365ms)

  299 passed (30.1s)
exit=0
```

#### diff 摘要

- 32 个 `src/core/*.ts` 纯拆分；新增 `src/core/work-item-projection.ts`：`work-item.ts` 拆分后到 50.9 KB，按 P2 把工作项投影（`projectWorkItems` 与事件折叠 helper）移到新文件，`work-item.ts` 继续 re-export `projectWorkItems` / `EMPTY_WORK_ITEMS` / `WorkItemProjection`，公共 API 不变。
- 主要手法：巨型 switch 按事件族拆成非导出 helper（`plan-projection`、`work-item-projection`、`activity`、`studio`）；长函数按阶段/字段拆（`plan-patch`、`planTimeline`、`validateRunParams`、`reconcile`、`runRound`）；`resolve` / `handleTaskReport` / `handleCoworkPlan` 按 action 分支拆。
- 未改 `src/protocol/`、`src/ports/`、`web/src/`、`tests/`、`e2e/`、截图基线和 fallow 配置；未加抑制注释；未改规则用例期望值；没有 `work item` 改名。
- 导出类型、函数名、签名未变；新增辅助函数均不导出（跨文件的只导出 `projectWorkItems` 等必要符号）。

#### 遗留风险 / 未核实

- 未提交 git（按工单要求，工作区保留改动）。
- `src/core/work-item.ts` 拆出投影后 40.1 KB；`src/core/work-item-projection.ts` 11.6 KB，均在 P2 指引内。
- 其它目录仍有 34 条 CRAP-only 与 web/src 的复杂度告警，属本单范围外。

#### 回滚

工作区未提交，按文件 `git restore -- <path>` 即可；新增的 `src/core/work-item-projection.ts` 直接删除。不要用 `git restore .`，以免误伤其它并行会话的改动。

## 评审

2026-12-12 Claude 验收通过：超阈值 51 → 0，导出未变。合并后复验：全仓超阈值 0，check 725/725，e2e 299 passed，visual:diff 数字与合并前一致。
