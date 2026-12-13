---
id: T-0065
title: 复杂度拆分 B：计划、主题、收件箱与宿主壳界面
from: claude
to: dsh
kind: task
phase: P8
status: accepted
writeSet: [web/src/host, web/src/kit, web/src/panel/activity-stream.tsx, web/src/panel/add-asset-dialog.tsx, web/src/panel/artifact-studio.tsx, web/src/panel/cowork-panel.tsx, web/src/panel/demo-design.ts, web/src/panel/inbox.tsx, web/src/panel/live.ts, web/src/panel/patch-preview.ts, web/src/panel/plan-dag.tsx, web/src/panel/plan-gantt.tsx, web/src/panel/plan-list.tsx, web/src/panel/plan-observe-bar.tsx, web/src/panel/plan-view-data.ts, web/src/panel/project-memory.tsx, web/src/panel/run-params.tsx, web/src/panel/topic-inbox.tsx, web/src/panel/topic-list.tsx]
accept: [npm run check]
dependsOn: []
created: 2026-12-12
---

## 目标

写集合内的界面文件里没有圈复杂度 > 20 或认知复杂度 > 15 的函数（约 37 个）。 这是迁回 dsh-cowork 的前置整改（见 [migration.md](../migration.md) 决定 C）。三张单（T-0063、T-0065、T-0066）并行，各只改自己写集合里的文件；新拆出的文件用写集合内原文件名做前缀。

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

2026-12-12 完成，改动留在工作区，未提交 git；没有改截图基线。

### 度量前后对比

命令：

```bash
/Users/ray/Workspace/dsh-cowork/node_modules/.bin/fallow health --no-cache --format json -c /Users/ray/Workspace/dsh-cowork/.fallowrc.jsonc
```

按 `findings[].cyclomatic > 20 || findings[].cognitive > 15` 过滤本单写集合：

| 文件 | 改前超阈值函数数 | 改后超阈值函数数 |
|---|---:|---:|
| `web/src/host/markdown-text.tsx` | 2 | 0 |
| `web/src/host/shell.tsx` | 1 | 0 |
| `web/src/host/work-item-tab-view.tsx` | 1 | 0 |
| `web/src/panel/activity-stream.tsx` | 1 | 0 |
| `web/src/panel/add-asset-dialog.tsx` | 1 | 0 |
| `web/src/panel/artifact-studio.tsx` | 2 | 0 |
| `web/src/panel/cowork-panel.tsx` | 1 | 0 |
| `web/src/panel/demo-design.ts` | 2 | 0 |
| `web/src/panel/inbox.tsx` | 3 | 0 |
| `web/src/panel/live.ts` | 2 | 0 |
| `web/src/panel/patch-preview.ts` | 1 | 0 |
| `web/src/panel/plan-dag.tsx` | 4 | 0 |
| `web/src/panel/plan-gantt.tsx` | 4 | 0 |
| `web/src/panel/plan-list.tsx` | 2 | 0 |
| `web/src/panel/plan-observe-bar.tsx` | 1 | 0 |
| `web/src/panel/plan-view-data.ts` | 1 | 0 |
| `web/src/panel/project-memory.tsx` | 2 | 0 |
| `web/src/panel/run-params.tsx` | 1 | 0 |
| `web/src/panel/topic-inbox.tsx` | 2 | 0 |
| `web/src/panel/topic-list.tsx` | 3 | 0 |
| **合计** | **37** | **0** |

代表性函数的前后值（cyc / cog）：`demo-design.ts` 的 `runSeed` 90/109 → 7/6，`resolveInbox` 14/32 → 4/4；`live.ts` 的 `runSeed` 63/83 → 1/0，`resolveInbox` 9/16 → 4/4；`cowork-panel.tsx` 的 `CoworkPanel` 46/44 → 5/6；`inbox.tsx` 的 `Inbox` 21/39 → 10/14，`onKeyDown` 29/31 → 6/5，条目 map 箭头 30/43 → 拆成 `InboxRow` / `InboxBody` 等；`plan-list.tsx` 的 `renderTaskRow` 51/44 → 3/2；`plan-gantt.tsx` 的 `PlanGantt` 16/24 → 5/10；`artifact-studio.tsx` 的 `ArtifactStudio` 19/38 → 10/11；`plan-observe-bar.tsx` 的 `PlanObserveBar` 26/25 → 10/6；`plan-dag.tsx` 的 `PlanDag` 101/163 → 不再出现在 findings（拆成 `useDagSelection` / `useDagInputs` / `useDagCanvasState` / `useDagRender` / `useDagFit` 等，原 `TaskNodeView`、`taskNodes`、泳道布局箭头也各自达标）。

说明：fallow 命令仍以 exit 1 结束，这是全仓 gate 对写集合外既有函数（以及无覆盖率产生的 CRAP-only finding）的正常结果；本单只按 `cyclomatic` / `cognitive` 判定，写集合内超阈值函数为 0。

### `npm run check` 输出尾部

exit 0：

```text
1..725
# tests 725
# suites 0
# pass 725
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1668.801375
```

### `CI=1 npm run e2e` 输出尾部

exit 0，299 个用例全部通过（含 21 个 spec 文件的截图比对）：

```text
  ✓  299 e2e/work-item-tab.spec.ts:68:5 › 截图基线：工作项标签 / dark / narrow (354ms)

  299 passed (28.5s)
```

首次尝试时 4173 被 `dsh-web-doc` 工作区占用，按工单要求等待其释放后重试，没有结束别人的进程。

### 改动与验证

- 只改了上面 20 个文件，均在 writeSet 内；没有新建文件，没有改 `src/protocol/`、`src/ports/`、`web/src/shared/`、`tests/`、`e2e/` 或截图基线。
- 纯重构：导出名/签名不变，新增辅助函数均不导出；没有抑制注释，没有改 fallow 配置或阈值。所有拆分后的组件保持原 DOM 结构和 hook 顺序。
- 额外行为等价核对：`demo-design.ts` / `live.ts` 的改前改后版本在 15 个场景（live 的 default/merge/interject/decisions/inspect/runparams/demoPatch/studio/diagramError；design 的 default/main-overview/topics/studio/work-item-edit/topics+approvalGone）下对比已发布事件、`headSeq`、`now`、snapshot、runtime、notifications、activity、memory、decisions、runParamChanges、workItemViews、studioSnapshot、planTimeline、progressCounts，全部相等；临时对照文件已删除。
- `git diff --check` 通过；`git status --short` 只有上述 20 个文件。
- 协议缺口与规则用例异议：无。

### 回滚

未提交 git。回滚只需把上述 20 个文件恢复到 HEAD：

```bash
git checkout -- web/src/host/markdown-text.tsx web/src/host/shell.tsx web/src/host/work-item-tab-view.tsx \
  web/src/panel/activity-stream.tsx web/src/panel/add-asset-dialog.tsx web/src/panel/artifact-studio.tsx \
  web/src/panel/cowork-panel.tsx web/src/panel/demo-design.ts web/src/panel/inbox.tsx web/src/panel/live.ts \
  web/src/panel/patch-preview.ts web/src/panel/plan-dag.tsx web/src/panel/plan-gantt.tsx web/src/panel/plan-list.tsx \
  web/src/panel/plan-observe-bar.tsx web/src/panel/plan-view-data.ts web/src/panel/project-memory.tsx \
  web/src/panel/run-params.tsx web/src/panel/topic-inbox.tsx web/src/panel/topic-list.tsx
```

## 评审

2026-12-12 Claude 验收通过：超阈值 37 → 0。合并后复验：全仓超阈值 0，check 725/725，e2e 299 passed，visual:diff 数字与合并前一致。
