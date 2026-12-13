# 只被测试使用的导出与迁回后的消费者

V0.6 §4.5 第 5 项。`freeze/v0.7` 时，下列 `src/core` 导出在本仓库里只有测试引用（规则用例随核心原样迁回，测试要直接调用它们），迁回后的生产消费者见右列（步骤号见 dsh-cowork V0.7 计划 §5）。迁回时若消费者没有用到某个导出，按 dsh-cowork 的导出基线收回。

只在本模块内使用的常量与函数已改为私有。仍导出而无外部引用的类型是导出函数签名的一部分。

| 模块 | 导出 | 消费者 |
|---|---|---|
| `bus.ts` | `BusContext`、`BusDisposition`、`classifyMessage`、`PendingWake`、`WakeBatch`、`takeWakeBatch`、`deliveryKey` | L7 宿主适配器（投递与唤醒） |
| `decision.ts` | `decisionTemplate`、`checkDecisionBody`、`decisionPath` | L8 工具（决策提案与裁决） |
| `document-tool.ts` | `DocumentToolDeps`、`handleDocumentTool` | L8 `cowork_document` 工具 |
| `generated-docs.ts` | `generatedDocList`、`contractMarkdown`、`lineDiff`、`generatedDocView` | L10 路由 `GET /generated-docs…` |
| `interjection.ts` | `InterjectionErrorCode` | L10 面板路由（插话） |
| `markdown-tools.ts` | `toggleTaskItem`、`markdownTable` | L12 文档标签编辑器 |
| `merge-flow.ts` | `MergeFlow` | L7 宿主适配器（合并） |
| `notifications.ts` | `createNotificationCommands` | L10 面板路由（通知） |
| `orchestrator.ts` | `Orchestrator` | L7 宿主适配器（派发回合） |
| `plan-observe.ts` | `GanttLayout` | L10 路由与 L11 甘特 |
| `plan-propose.ts` | `createPlanProposals` | L8 `cowork_plan` 工具 |
| `plan-submit.ts` | `PatchCommandError`、`patchInput`、`handlePlanSubmit` | L8 `cowork_plan` 工具 |
| `plan-timeline.ts` | `latestSessionObservations`、`sessionObservedPayloads`、`createDeadlineCommand` | L7 适配器与 L10 时间线路由 |
| `policy-check.ts` | `policyViolations`、`createPolicyChecker` | L7 宿主适配器（规则检查） |
| `project-memory.ts` | `blackoutText`、`MemoryCommandError` | L10 面板路由（项目记忆） |
| `reconcile.ts` | `LedgerInput`、`WatchdogLedger`、`watchdogLedger`、`watchdogTickMode`、`Reconciler` | L7 看门狗适配器 |
| `run-params.ts` | `validateRunParams` | L10 面板路由（运行参数） |
| `runtime-view.ts` | `runtimeChanged` | L10 路由与 SSE |
| `scheduler.ts` | `SchedulerInput`、`SkipReason` | L7 宿主适配器（派发） |
| `session-inspect.ts` | `DEFAULT_SESSION_PATTERN_PARAMS`、`detectSessionPatterns`、`SessionInspector` | L7 会话巡检适配器 |
| `studio.ts` | `StudioErrorCode` | L10 工作室路由 |
| `studio-export.ts` | `ExportErrorCode`、`ExportError`、`exportLocation`、`createExportCommand`、`assetLibrary` | L10 导出路由 |
| `task-report.ts` | `TaskReportInput` | L8 `cowork_task_report` 工具 |
| `task-state.ts` | `assertTransition` | L4 核心内部与 L7 |
