# 协议 v2.0.0

代码是权威：`src/protocol/`。本文说明结构和取舍，不重复字段注释。改动规则见 [AGENTS.md](../AGENTS.md) 第 2 节；只有 Claude 改协议。

来源：架构文稿「架构」「组件详细设计」两页（Plan › Feature › Task、五个组件、工具清单、状态机）。

## 1. 文件

| 文件 | 内容 |
|---|---|
| `model.ts` | Plan、Feature、Task（含 TaskContract）、Assignment、Message、Timer、Policy、RunParams、TopicProfile / TopicRuntime |
| `task-state.ts` | 任务状态转换表、活跃与终态、转换原因 |
| `plan-state.ts` | 计划状态转换表 `PLAN_TRANSITIONS`（draft → approved → active ⇄ paused → done / cancelled） |
| `patch.ts` | PlanDraft（导入或规划器产出）、PlanPatch 与 7 种补丁操作、PlanIssue（校验结果；P5 加 plan_closed、unknown_task、task_locked、cancelled_dependency）、PatchProposal 与批准原因（P5） |
| `tools.ts` | 四个新工具的参数与结果、调用者门禁 |
| `events.ts` | 事件目录（21 种，P2 加 `plan.run_params_changed`）、DomainEvent 信封、看门狗信号（P2 加 `approval_pending`、`WATCHDOG_ACTIONS`，`watchdog.signal` 载荷加 key / action / sessionId / dryRun / inboxItemId） |
| `panel.ts` | 收件箱条目（P2 加可选 `sessionId`）、面板快照、HTTP 路由、SSE 事件、`PROTOCOL_VERSION` |
| `defaults.ts` | 运行参数与预算的默认值 |
| `observe.ts` | P8：运行态 `RuntimeView`（主题行 `TopicView`、`SESSION_STATES`、`TOPIC_GROUPS`、健康）、计划时间线 `PlanTimeline`（区间、轮换刻度、token 桶、按主题时间线）、项目记忆 `ProjectMemoryView`（`RuleView` 与 `PolicySource`、所有权、`PlanSummary`）、只读文档 `GeneratedDocSummary` / `GeneratedDocView`（plan / patch / contract / handoff） |
| `document.ts` | P4：工作项（Markdown 文档）、文字锚点 `TextAnchor`、批注串、建议、8 种工作项事件载荷、`DocumentView` |

前后端只从 `src/protocol/index.ts` 导入。协议只有类型和常量，不依赖 Node 或 DOM。

## 2. 数据模型

- **Plan**：`rev` 单调递增，每次补丁或 policy 变化 +1。`status`：draft → approved → active ⇄ paused → done / cancelled。`autonomy`：manual / auto-low / auto。`policies` 自带 `policiesRev`，任务契约记录投递时的值，看门狗据此补发。`runParams` 只放本计划覆盖的项。
- **Feature**：对主题多对一；`topicId` 在第一次路由后绑定（事件 `feature.topic_bound`）。`ownedScope` 是主题的写集合，合并许可据此检查。
- **Task**：`contract` 是路由器每次投递都带的完整契约（objective、acceptance、inScope / outOfScope、inputs / outputs、estimate、risk、affinity、reviewPolicy、policiesRev）。`inScope` 为空表示只读任务，不占路径锁。`gate` 是人工门：高敏感任务（risk=high）必须 `passed` 才能调度。`readySince` 用于等待老化排序。
- **Assignment**：一次派发一条；轮换时换 `sessionId`。`state`：reserved → dispatched → running → released。`lockedPaths` 是预留时占用的写集合；未释放的 assignment 同时占一个并发槽位。`tokensAtStart` / `tokensAtEnd` 用于按任务记 token（P3：开始 = 派发时 `assignment.dispatched.sessionTokens`，没有读数则取第一条有读数的进展；结束 = 最近一次进展读数，释放后即完成时读数；用量 = 两者相减）。`releasedAt`（P3）是释放时间，甘特与运行观测用。
- **Message**：消息总线信封；上行 6 种（progress、done、question、blocker、conflict、replan-request），下行 5 种（assign、answer、steer、cancel、status-query）。正文 ≤ 2000 字符，只附引用不转贴全文。
- **Timer**：plan / watchdog / digest；`wakesMaster` 区分走宿主 schedule（需要 master 判断）还是插件内 interval（看门狗，不唤醒模型）。

## 3. 任务状态机

主路径 9 个：pending → ready → reserved → dispatched → running → reported → in_review → merge_ready → done。评审 needs_revision：in_review → running。

异常 4 个：blocked、suspect、replanning、cancelled，可以从活跃状态进入，处置完回到 ready。

在文稿之外补了三条（写在 `task-state.ts` 文件头）：

1. blocked、suspect 可以直接回 running（同一会话回了话、继续干），不必重新调度；
2. reported 可以直接 done（只读任务或 reviewPolicy=none 的验收）；
3. ready → pending（依赖被重新打开）。

## 4. 工具（P0 四个，P5 加 cowork_document）

| 工具 | 调用者 | 门禁 |
|---|---|---|
| `cowork_plan` | master | role=master，delegationDepth=0 |
| `cowork_plan_submit` | planner 子代理 | role=subagent，delegationDepth ≤ 1 |
| `cowork_task_report` | topic | role=topic，delegationDepth=0 |
| `cowork_message` | master | role=master，delegationDepth=0 |
| `cowork_document` | topic | role=topic，delegationDepth=0；另按工作项检查权限（P5） |

门禁表在 `TOOL_ACCESS`。子代理只能调 `cowork_plan_submit`，这条同时用来堵「子代理经 cowork_project_init takeOver 抢走 master」的漏洞：迁回时现有 cowork 工具入口也按同一个 `ToolCaller.delegationDepth` 加门禁。

- `cowork_plan` 用 `action` 合并 9 个动作（P5 加 replan）；结果只回 id、版本、≤ 600 字的摘要，不回计划全文。
- `cowork_task_report` 统一上报；`kind=done` 必带 `handoff`（摘要、HEAD、改动路径、命令与退出码、未决问题、产物引用），写进 `.dsh-cowork/handoffs/`。上报类型 `blocked` 对应消息总线的 `blocker`。
- `cowork_document`（P5，2026-12-06 用户定）：主题对工作项的操作单独成工具，不借 `cowork_task_report`（上报说任务状态、驱动状态机与看门狗；建议说文档内容，常在任务完成后或没有任务的文档上发生）。action：`suggest`（≤ 20 条 SuggestionDraft，逐条入库，被拒的不影响其他）、`reply`（回复批注）。权限：工作项任务所属 Feature 绑定本主题，或这份文档上有批注「让主题修改」投给了本会话。lab 不受 dsh-cowork KI-49「新增 ≤ 5 个」限制，迁回时再调整那条规则。
- `cowork_message` 的 `verbatimUserQuote` 用于用户授权或决定的原话转发，正文前加「【用户原话转发】」，插件不改写。

## 5. 事件

一个事实一个归宿：所有变化都是只追加的事件，快照是投影。信封：`seq`（项目内单调，由事件日志分配）、`at`、`projectId`、`type`、`actor`、`payload`。事件类型和载荷见 `EventPayloads`；新增事件类型属于协议变更。

`host.suspended { from, to }`（P3）：宿主在这段时间没跑看门狗 tick（睡眠或卡住），由对账在唤醒宽限 tick 写入；overrun 和运行观测的耗时扣掉这段。

评审事件（1.11.0）：`review.recorded { taskId, verdict: pass | needs_revision, note, topicId, topicName, sessionId }`，由编排器的 `recordReview` 写在它引起的 `task.status_changed` 之前、同一次 append。计划投影把它当空操作；工作室用 `projectReviews` 生成「报告 · 评审」卡片。

工作项事件（P4）：`document.created / revised`、`annotation.added / replied / resolved / asked`、`suggestion.proposed / resolved`。计划投影把它们当空操作，只推进 seq；由 `projectDocuments` 单独折叠。`document.revised` 是整篇替换，revision 必须是当前 + 1，折叠时重定位该工作项的批注和待处理建议。

补丁提案事件（P5）：`plan.patch_proposed { proposal }`（随后同一次 append 写收件箱 replan 条目）、`plan.patch_resolved { proposalId, status: applied | rejected | stale, toRev }`（applied 时同一次 append 里先写 plan.patched）。计划投影的 `proposals` 折叠它们；面板快照带 `patchProposals`，DAG 补丁预览叠加 status = open 的提案。

图表与画布（P6）：`Document.kind` 加 `diagram`（Mermaid 源码，Pele 渲染）和 `canvas`（Excalidraw 场景 JSON，规范化输出）。批注多一个元素锚点 `element`（`ElementAnchor { elementId, label, revision }`）：图表上点元素批注时同时有文字锚点（节点定义行）和元素锚点；画布批注只有元素锚点（`anchor` 为 null）。画布的模型修改走按元素建议 `suggestion.elements_proposed { suggestion: ElementSuggestion }`（一组 `ElementChange { elementId, baseVersion, element }`，整体接受或拒绝，接受与拒绝共用 `suggestion.resolved`）；用户保存走 `revise-canvas`，版本落后时按元素三方合并，两边都改的元素取用户这边并列进 conflicts。`DocumentView` 多 `elementSuggestions`。

插话（P7，1.3.0）：用户中途插话由 master 分成三类（`InterjectionKind`：decision / policy / request），经 `cowork_plan { action: 'interject' }` 交给插件直接执行，不先问。事件 `interjection.classified { interjection }`（`Interjection.effect`：forwarded 转发给任务的主题会话 / policy_added 记为规则，同一次 append 先写 `plan.policy_changed` / replan_requested 交规划器）与 `interjection.revoked { interjectionId }`。活动流条目带 `revoke` 时可撤回：转发的任务未结束、规则总可以、新需求在之后没有 `plan.patched` 前。规则见 `src/core/interjection.ts`。

决策记录（P7，1.4.0）：照搬 dsh-cowork `.agents/notes/` 的生命周期（`DECISION_STATUSES` proposed → implemented / rejected）与六个类别（`DECISION_CLASSES`）。`DecisionRecord` 只存元数据，正文是一份 markdown 工作项（可批注、提建议）。事件 `decision.proposed { decision }`（同一次 append 先写正文的 `document.created`，工作项 taskId 为 null，不占任务的 documentId）与 `decision.resolved { decisionId, status, revision }`（同一次 append 先写骨架重写的 `document.revised`，带新 `path`）。master 经 `cowork_plan` 的 `decision_propose` / `decision_resolve` 写入，结果带 `decision { decisionId, path }`；骨架不合就拒。落地后不原地改，推翻用新记录的 `supersedes`。工作室「决策记录」类别、活动流「决策 · 提案 / 落地 / 驳回」由它生成。规则见 `src/core/decision.ts`，写法见 `skills/decision-record/SKILL.md`。

`document.revised` 加可选 `path`（1.4.0）：给了就同时移动工作项路径。

计划投影（1.4.0）：`document.created` 的 item.taskId 指向的任务还没有 documentId 时，同步 `Task.documentId`（P4 待定的「关联方式」按技术方案定为创建时同步；计划 rev 不变）；`host.suspended` 折叠进 `Projection.suspensions`，`PanelSnapshot.suspensions` 带出，面板的运行观测按活跃时间算（补上 P3 的协议缺口）。

会话巡检（P7，1.5.0）：`WATCHDOG_SIGNALS` 加 `session_pattern`，`WATCHDOG_ACTIONS` 加 `hint`（steer 一句提醒给会话），`watchdog.signal` 加可选 `rule`（`SESSION_RULES`：R1 轮询等待、R2 盲目重试、R3 环境阻塞反复、R6 写已废止的过程文件、R7 仓库开关 / 越权合并、R8 上下文过大、R9 git 身份异常、R10 密钥外泄风险；R4、R5 仍在 `evaluateLeases`，R11 不做）。端口 `SessionHost.recentToolCalls(sessionId, limit)` 给出 `SessionToolCall`；`ApprovalSignal`（asked / decided / host_restarted）由适配器按 `core/approval-tracker.ts` 折叠成 `ObservedSession.pendingApprovalSince`（补 P2 的数据源缺口）。规则见 `src/core/session-inspect.ts`。

项目级运行参数默认（P7，1.5.0）：事件 `project.run_params_changed { runParams }`（整体替换覆盖 `DEFAULT_RUN_PARAMS` 的部分），投影 `projectRunParams`，快照 `PanelSnapshot.projectRunParams`（`runParams` 已按它与计划覆盖合并），路由 `POST /run-params/defaults`。存在事件日志而不是 KvStore（面板要经 SSE 收到变化）。规则见 `src/core/run-params.ts` 第四条。

运行观测（P8，1.7.0）：设计稿列表的上下文列、甘特的截止与等审批 / 空闲未上报 / 阻塞区间、DAG 选中详情的会话状态、主题页、项目记忆、运行总览要的数据。分三组，都不进 `PanelSnapshot`：

- **运行态** `RuntimeView`：来自宿主 session/list 与主题目录，不是事件投影。插件每个看门狗 tick 后用 `runtimeView` 算一次，`runtimeChanged` 为真才经 SSE 推 `{ type: 'runtime' }`；首屏读 `GET /runtime`。主题行带会话状态与起始时间、分组、当前任务、续 N（rotate 派发次数）、一行摘要（最近一条上行消息首行）、上下文用量、待审数。列表上下文列、DAG 会话状态按 `currentTaskId` 或 assignment 的 topicId 对上主题行。
- **计划时间线** `PlanTimeline`：要读事件历史，走 `GET /plans/:planId/timeline`。新事件 `session.observed { sessionId, running, pendingApprovalSince, lastEventAt }` 只在会话运行态变化时写（`createSessionObserver().observe()`，宿主每个 tick 调，和对账并列），空闲 / 等审批区间与按主题时间线由它得出；阻塞区间来自 `task.status_changed`；轮换刻度来自 route = rotate 的 `assignment.dispatched`；token 桶来自派发与进展的 sessionTokens 读数差。`Plan.deadline`（可选）由 `PlanDraft.deadline` 带入，`POST /plans/:planId/deadline` 改，事件 `plan.deadline_changed`（rev + 1）。
- **项目记忆** `ProjectMemoryView`：`GET /memory`。规则来源由事件推出（插话 → user，带原话与 `Interjection.sessionId`；面板加的 → panel；master → master；随计划来的 → plan），不改 `Policy` 形状；送达 = 在途会话里契约或补发的 policiesRev 已覆盖该规则的数量；违反 = 带 `watchdog.signal.policyId` 的信号数（1.7.0 还没有检测器写它，先为 0）。约定是新对象 `Convention`，事件 `project.convention_changed`，路由 `POST /memory/conventions`、`/remove`；所有权由 Feature 写集合与主题绑定得出；计划摘要在计划 done / cancelled 后由 `observePlan` 与事件算出。「新增规则」走 `POST /memory/policies`。

规则见 `src/core/runtime-view.ts`、`plan-timeline.ts`、`project-memory.ts`。

1.8.0 补上 1.7.0 暂缓的几项（P8 第二批）：
- **规则检查**：`Policy.check?: PolicyCheck`（forbid_path / forbid_command / require_before），`createPolicyChecker().check()` 每个 tick 按会话工具调用判定，写 `watchdog.signal { kind: 'policy_violation', policyId }` 并 steer 提醒；项目记忆的违反次数由它计数。`POST /memory/policies` 可带 check。
- **通知**：收件箱底部「通知 N」（用户 2026-12-11 定）。`NotificationEntry` 从事件生成（合并、轮换、开工、计划结束、补丁应用），事件 `notification.read { upToSeq }` 记已读；`GET /notifications`、`POST /notifications/read`。
- **完成度与合并队列**：`cowork_task_report` 的 progress（0–1）进 `assignment.progress.progress` 与 `Assignment.progress`；`PlanTimeline.mergeQueue` 给出 merge_ready 任务的先后。
- **分钟估时**：`TaskEstimate.minutes?`；`taskEstimateMinutes` 缺省按规模；甘特条长、派发时限、`TaskObservation.estimateMinutes` 都用它。
- **禁开时段显示为规则**：`ProjectMemoryView.runParamRules`。
- **只读文档**：计划全文、补丁差异、任务契约（带上一版差异）、交接（`message.posted` 的 kind = done 载荷另带 `handoff`）。`GET /generated-docs`、`GET /generated-docs/:docId`，类型 `GeneratedDocSummary`、`GeneratedDocView`、`DiffLine`。规则见 `policy-check.ts`、`notifications.ts`、`generated-docs.ts`。

1.9.0（P8 第三批，工作室与编辑器的逻辑部分）：
- **图表与画布导出进工作室**：`STUDIO_ASSET_SOURCES` 加 `export`，`StudioAsset.exportOf?: ExportRef { documentId, revision, format }`，`EXPORT_FORMATS = svg | png`（图表只 svg）。`POST /documents/:documentId/export` 登记一条资料，位置 `exports/<文件名>-r<版本>.<格式>`；图片由宿主在面板渲染后写到该位置，协议只登记。工作室里 subtype 为「导出」。
- **素材库**：`GET /studio/library` → `LibraryItem[]`，资料里的图片（png / jpg / jpeg / gif / svg / webp），带插入正文用的 `![标题](位置)`。
- **Markdown 编辑工具**：`OutlineEntry`（目录）；`markdownOutline`、`toggleTaskItem`（复选框）、`markdownTable`（表格网格）、`imageMarkdown`（正文内嵌图）都是纯函数，改正文仍走工作项 revise。块手柄、/ 菜单是编辑器界面，不进协议。
- 图表标签头并成三段（阅读 / 编辑 / 源码，修订并进阅读）是纯界面改动，沿用 `SuggestionView`，协议不变。规则见 `studio-export.ts`、`markdown-tools.ts`。

P0 先落在 `.dsh-cowork/events.jsonl`；R2 事件日志落地后迁入，信封不变。

## 6. 面板接口与 SSE

- HTTP 路由（`PanelRoutes`）：`GET /snapshot`、`GET /plans/:planId`、`GET /activity`、`POST /inbox/:itemId/resolve`、`POST /plans/:planId/run-params`、`GET /events`（SSE）。每个请求带宿主给的 `sessionId`。
- P4 工作项路由：`GET /documents/:documentId`（右侧栏标签打开时读一次 `DocumentView`）、`POST /documents/:documentId/annotations`、`POST /annotations/:threadId/replies | resolve | ask`、`POST /suggestions/:suggestionId/resolve`、`POST /documents/:documentId/revise`（带 baseRevision，过期拒绝）。
- P6 路由：`POST /documents/:documentId/element-annotations`（图表、画布上点元素批注）、`POST /documents/:documentId/revise-canvas`（画布保存，回 `{ revision, mergedFrom, conflicts }`）。
- P7 路由（1.1.0）：`POST /documents/:documentId/convert-to-canvas`（图表「转为画布」：面板把 Mermaid 换算成 Excalidraw 场景 JSON 后提交，核心建新的 canvas 工作项，回 `{ documentId }`）。
- P7 路由（1.3.0）：`POST /interjections/:interjectionId/revoke`（活动流「撤回」；不能撤回时回 `unknown` / `already_revoked` / `not_revocable`）。
- SSE 事件名 `cowork.plan.events`；载荷 `PanelStreamEvent`：`hello`（带协议版本和 seq）→ `event`（领域事件原样推送）/ `resync`（要求重拉快照）/ `heartbeat`（15 秒）。
- 断线重连：先 `GET /snapshot`，再从快照的 `seq` 之后续传。

原型里由 `web/src/host/host-sim.ts` 模拟（目前只有 hello 和心跳）；迁回时由宿主适配器实现同一组路由。

## 7. 核心模块与端口

- 端口（`src/ports/`）：Clock、EventLog、SessionHost、Ticker、KvStore、PanelPublisher。`ObservedSession.pendingApprovalSince`（P2 加）：会话挂在宿主审批上的开始时间，没有为 null。核心代码只依赖端口；测试用注入时钟，不用 sleep。
- 核心（`src/core/`）：scheduler、router、watchdog、bus 是纯函数，plan-store 是事件之上的投影与命令。规则写在各文件头，表格用例在 `tests/rules/`。
- PlanStore（`plan-store.ts`）：命令层，每条命令「校验 → 一次 `events.append` 写入 → 逐条经 publisher 推送」。P0 三条命令：`snapshot`、`importPlan`（返回 `planId` 或 null 与问题列表；有 error 不入库，featureId / taskId 项目内唯一）、`setPlanStatus`（按 `PLAN_TRANSITIONS`）。拒绝抛 `PlanCommandError`（`unknown_plan` / `illegal_status`）。`applyPatch` 已由 P5 的 `plan-submit.ts`（`createPatchCommands`）取代，PlanStore 上的占位保留到迁回前删除。
- 派发轮（`dispatch-round.ts`，P1）：scheduleRound → 逐个 routeTask → 事件（晋升、assignment.reserved、ready→reserved）+ 投递清单；宿主调用由编排器做。
- 上报处理（`task-report.ts`，P1）：`cowork_task_report` → message.posted、assignment.progress、状态转换；done 先确定性复核（HEAD、越界、命令退出码），不过进收件箱。
- 调度器（P0 规则）：候选 → 依赖 → 人工门 → 禁开时段 → 排序（关键路径、计划优先级、等待时长、taskId）→ Feature 串行 → 路径锁 → 槽位。P0 用字典序排序，加权打分推迟到并行阶段（P5）。
- 看门狗（`watchdog.ts`，P2）：`evaluateLeases` 每个 tick 比较 assignment 与 session/list，只产生 finding（kind、key、action）：lost_session → reclaim；approval_pending → alert（会话挂在宿主审批上 ≥ 3 分钟；审批期间不注入、时限暂停；1.10.0 起宿主给得出请求内容时条目是 approval，带「允许一次 / 拒绝」，只转达用户的点击）；stale_dispatch / silent_idle / stalled 走阶梯（status_query → 询问 10 分钟无回应 mark_suspect；每会话每小时最多 3 次注入、冷却 10 分钟，超限直接 mark_suspect）；overrun → alert；policies_behind → resend_policies。去重靠调用方传入的 openQueries、injections、handledKeys。orphan_reviewer 由对账处理。
- 对账（`reconcile.ts`，P2）：`watchdogLedger` 从历史 `watchdog.signal` 事件还原去重输入；`createReconciler(deps).reconcile({ dryRun })` 在启动和每个 tick 调一次，每条 finding 写 `watchdog.signal`（带 key、action、sessionId、dryRun、inboxItemId）并执行处置：状态询问与补发 policies 走 steer 注入；mark_suspect → suspect + 收件箱「疑似停滞」；reclaim → 释放租约，只读任务回 ready，写任务 suspect + 收件箱「会话丢失」；审批挂起、超时 → 收件箱告警（带 `InboxItem.sessionId` 会话直达入口）。dry-run 只写信号；去重历史按 dry-run / 实跑分开计。`watchdogTickMode` 给出每个 tick 的模式：进程刚启动或间隔 > max(2 × tick, 120 秒) 时按 dry-run 跑（启动、唤醒宽限）。
- 计划观测（`plan-observe.ts`，P3）：`activeMinutes` / `suspensionsFrom`（活跃时间）；`taskPredecessors`（任务依赖 + Feature 依赖接到上游末端任务）；`dagLayout`（最长前驱链分层，层内按 Feature、任务顺序）；`observePlan`（按任务的派发 / 完成时间、会话、活跃耗时、token，计划汇总计数）；`ganttLayout`（完成 / 进行中 / 取消按 assignment 实际时间，未开工按依赖估位，不模拟槽位）。`reconcile({ dryRun, resumedFrom })` 在唤醒时写 `host.suspended`；overrun 按活跃时间。
- 收件箱操作（`inbox-resolve.ts`，P2）：`createInboxResolver(deps).resolve({ itemId, actionId, note })` = `POST /inbox/:itemId/resolve`；关闭条目并按 actionId 推进：approve（计划 → active）、answer（blocked → running，原话排队投给主题）、cancel、requeue（释放租约回 ready，cause / reason 'requeued'）、accept、revise。被拒抛 `InboxResolveError`。
- 运行参数（`run-params.ts`，P2）：`effectiveRunParams(defaults, plan)` 浅合并并给出被覆盖的键；`validateRunParams` 字段级校验；`setRunParams` = `POST /plans/:planId/run-params`，写 `plan.run_params_changed`（整体替换计划覆盖，rev + 1）。
- 消息总线（`bus.ts`，P2）：`classifyMessage` → record / inject / wake / inbox / deliver；blocker 只进收件箱不唤醒 master（与 P1 一致）；`takeWakeBatch` 去重（dedupeKey 留最新）、排序（优先级 → 时间）、60 秒窗口合批、每批 ≤ 5。
- 文字锚点（`text-anchor.ts`，P4）：`anchorFromRange`（原文 + 前后各 32 码元 + 行号 + 版本）；`relocateAnchor`（找原文的全部候选，按前后文匹配长度打分，同分取离原行号最近、再取靠前；exact / moved / stale）；`applySuggestion`；`suggestionSegments`（待处理建议叠在原文上，重叠的后来者进 conflicts，找不到的进 stale）。
- 工作项（`document.ts`，P4）：`projectDocuments` 严格折叠工作项事件；`documentView`；`createDocumentCommands` 七条命令（addAnnotation、reply、resolveThread、askTopic、propose、resolveSuggestion、revise），被拒抛 `DocumentError(code)`。接受建议在同一次 append 里先写 `suggestion.resolved` 再写 `document.revised`。「让主题修改」排队投给主题会话，要求用建议模式。
- 补丁计算（`plan-patch.ts`，P5）：`planPatch(input, patch, ctx)` 纯函数。整份拒绝 stale_rev / plan_closed；逐个操作作用在工作副本上，「可编辑」= pending / ready / replanning（cancel 只拒绝 done / cancelled）；split / merge 取消原任务并把下游依赖改指新任务；补丁后用 validatePlanDraft 复核（warning 只留涉及新增或变化任务的）并查 cancelled_dependency。结果：toRev、新增 Feature、新增或内容变化的任务快照、状态转换（取消、replanning → pending、ready 多了未完成前驱 → pending，cause 一律 patch_applied）、释放在途 assignment、批准原因（manual / high_risk / cancels_active / replan_budget；draft 计划不需要批准，auto 只看预算）。
- 补丁入库（`plan-submit.ts`，P5）：`createPatchCommands` 的 `submitPatch`（不需要批准 → plan.patched + assignment.released + task.status_changed；需要批准 → plan.patch_proposed + 收件箱 replan 条目，操作 apply_patch / reject_patch）与 `resolveProposal`（批准时按当前快照重算，计划已变则提案 stale）；`handlePlanSubmit` = cowork_plan_submit（P5 第一批只收 kind = patch）。
- 重规划（`replan.ts`，P5）：`cowork_plan { action: 'replan', planId, reason, taskIds? }` 不改计划，只回 `plannerBrief`（计划快照、原因、可改范围、提交格式）；master 派生 planner 子代理，子代理 cowork_plan_submit(kind=patch)。补丁应用后 `patchNotices` 给被取消任务的会话 steer 一句话；未被取消的在跑任务不打断。
- 合并许可（`merge-permit.ts`，P5）：`mergePermit` → merge / fix（退回主题：HEAD、门禁、评审）/ escalate（越界、跨主题 → master；高敏感 → 用户）。跨主题给默认建议：对方没有在途任务 → sequence（排序），否则 integration（集成任务）。
- 路由器（P0 规则）：Feature 已绑定主题时只等不换（busy / pending_review / path_conflict → wait；超线 → rotate）；未绑定时按现有结构化匹配（≥ 4 分且领先 ≥ 1）复用空闲主题，否则新建，不等待。

- 图表源码映射（`diagram-map.ts`，P6）：Pele SVG 只带 `data-id`（节点、分组、参与者 id；连线 `L_<起点>_<终点>_<序号>`），不带行号。`diagramSourceMap` 从 Mermaid 源码（flowchart、sequence）算出元素的定义行与出现行；`elementsAtLine`（源码 → 图）、`resolveDiagramElement`（图 → 源码，连线去掉序号按整对映射）、`elementDefinitionRange`（元素批注的文字锚点）。
- 画布场景（`canvas-scene.ts`，P6）：`parseCanvasScene` / `serializeCanvasScene`（规范化：丢软删除元素、固定外壳）；`checkElementChanges` / `applyElementChanges`（按 version 判断元素是否已变）；`mergeCanvasScenes`（按元素三方合并）。
- `cowork_document` P6 加 `suggest_elements { documentId, changes, rationale, threadId }`：画布按元素提一条建议；`suggest` 对画布逐条回 wrong_kind。
- 工作室与工作项阶段（`studio.ts`，P6 补充，协议 `src/protocol/studio.ts`）：左侧主区 Cowork 标签是 Artifact 工作室，条目来自工作项、重规划提案与评审结果（报告）和资料（`StudioAsset`，role input / output，source upload / link / file）。资料事件 `studio.asset_added` / `studio.asset_removed` / `studio.asset_updated`，接口 `GET /studio`、`POST /studio/assets`、`POST /studio/assets/:assetId/update`（资料卡「编辑」：角色、标题、地址）、`POST /studio/assets/:assetId/remove`。`documentStage` 把工作项分到 confirm / feedback / active / done（右侧「工作项」标签按它分组）。决策记录类别由决策记录（`decision.ts`，P7 1.4.0）填。
- 工作项确认（`document.ts` 第五条，P6 补充）：`POST /documents/:documentId/confirm { revision }` 写 `document.confirmed`；`DocumentView.confirmedRevision` 等于当前版本即「已完成」，改版后回到其他阶段。
- 活动流（`activity.ts`，P6 补充）：`activityEntries(events, ctx)` 从事件日志生成右侧「活动」标签的条目（category plan / topic / merge / asset / rule），只读。

## 8. 版本

`PROTOCOL_VERSION` 在 `panel.ts`。P0–P6 期间协议可以不兼容地变（0.1.0）。

**2026-12-06 冻结为 1.0.0**（P7，用户定）。之后按语义化版本：

- 新增字段、事件、接口、枚举值（不改已有含义）：升次版本（1.1.0、1.2.0…）。P7 第 5–8 项（批准模式、合并许可、插话分类与撤回、决策记录）都属于这一类。
- 只改注释或文档：升修订号。
- 改名、删字段、改枚举含义、改事件载荷形状：升主版本，**要先问用户**。

版本记录（2.0.0 之前的行保留当时的名字）：

| 版本 | 日期 | 改动 |
|---|---|---|
| 1.0.0 | 2026-12-06 | 冻结 |
| 1.1.0 | 2026-12-06 | 新增路由 `POST /work-items/:workItemId/convert-to-canvas`（转为画布） |
| 1.2.0 | 2026-12-06 | 规划器出整份计划：事件 `plan.proposed`；`cowork_plan propose` 加 `approval`（`PlanApprovalMode` always / auto）；`cowork_plan_submit kind = plan` 的 planId 取 propose 预留的 id。规则见 `src/core/plan-propose.ts` |
| 1.3.0 | 2026-12-06 | 插话三类分流：`INTERJECTION_KINDS`、`Interjection`、事件 `interjection.classified / revoked`、`cowork_plan interject`、`ActivityEntry.revoke`、路由 `POST /interjections/:interjectionId/revoke`。规则见 `src/core/interjection.ts` |
| 1.4.0 | 2026-12-06 | 决策记录：`DECISION_CLASSES`、`DECISION_STATUSES`、`DecisionRecord`、事件 `decision.proposed / resolved`、`cowork_plan decision_propose / decision_resolve`、`CoworkPlanResult.decision`；`workitem.revised` 加可选 `path`；`HostSuspension`、`PanelSnapshot.suspensions`；`workitem.created` 同步 `Task.workItemId`。规则见 `src/core/decision.ts`、`src/core/plan-projection.ts` |
| 1.5.0 | 2026-12-06 | 会话巡检：`session_pattern` 信号、`hint` 处置、`SESSION_RULES`、`watchdog.signal.rule`；端口 `SessionToolCall`、`recentToolCalls`、`ApprovalSignal`；项目级运行参数默认：事件 `project.run_params_changed`、`PanelSnapshot.projectRunParams`、路由 `POST /run-params/defaults`。规则见 `src/core/session-inspect.ts`、`approval-tracker.ts`、`run-params.ts` |
| 1.6.0 | 2026-12-06 | 运行参数按设计稿（`docs/design/p7/run-params.png`）补齐：`RunParams` 加 `featureBindsTopic`、`subagentModel`、`router { model, effort }`（`ROUTER_EFFORTS`）、`lowRiskSelfMerge`；`MODEL_PROFILE_DEFAULT`。批准模式并进「计划与补丁的批准」（`autonomy`）：propose 缺省 autonomy 取项目默认，approval 缺省按 autonomy 推出，全自动不因高风险进收件箱；计划覆盖的 autonomy 同步到 `Plan.autonomy`。保存后补发在跑任务；`runParamChanges` 给项目记忆的变更记录。规则见 `src/core/run-params.ts` 第五条、`plan-propose.ts`、`plan-projection.ts` |
| 1.7.0 | 2026-12-11 | 运行观测（P8）：新文件 `observe.ts`；`Plan.deadline?`、`PlanDraft.deadline?`、`Interjection.sessionId?`、`Convention`；事件 `plan.deadline_changed`、`project.convention_changed`、`session.observed`，`watchdog.signal.policyId?`；路由 `GET /runtime`、`GET /plans/:planId/timeline`、`POST /plans/:planId/deadline`、`GET /memory`、`POST /memory/policies`、`/memory/policies/:policyId/remove`、`/memory/conventions`、`/memory/conventions/:conventionId/remove`；SSE `{ type: 'runtime' }`。规则见 `src/core/runtime-view.ts`、`plan-timeline.ts`、`project-memory.ts` |
| 1.8.0 | 2026-12-11 | P8 第二批：`PolicyCheck` 与 `policy_violation` 信号；通知（`NOTIFICATION_KINDS`、`NotificationEntry`、`NotificationsView`、事件 `notification.read`、路由 `GET /notifications`、`POST /notifications/read`）；`assignment.progress.progress?`、`Assignment.progress?`、`PlanTimeline.mergeQueue`；`TaskEstimate.minutes?`、`TaskObservation.estimateMinutes`；`ProjectMemoryView.runParamRules`；只读文档（`DOCUMENT_KINDS`、路由 `GET /documents`、`GET /documents/:docId`、`message.posted.handoff?`） |
| 1.9.0 | 2026-12-11 | P8 第三批：`STUDIO_ASSET_SOURCES` 加 `export`、`StudioAsset.exportOf?`、`EXPORT_FORMATS`、`ExportRef`、`LibraryItem`、`OutlineEntry`；路由 `POST /work-items/:workItemId/export`、`GET /studio/library` |
| 1.10.0 | 2026-12-12 | 收件箱权限审批与处理结果（用户定）：`INBOX_KINDS` 加 `approval`、`ApprovalRequest`、`APPROVAL_DECISIONS`、`InboxItem.approval?` / `resolution?`；端口 `ObservedSession.pendingApproval?`、`ApprovalSignal.tool? / command?`、`SessionHost.decideApproval?`。审批只在用户点「允许一次 / 拒绝」时转给宿主，插件从不自动代答；宿主不支持时仍只给「打开会话」。规则见 `src/core/reconcile.ts`、`inbox-resolve.ts`、`approval-tracker.ts` |
| 1.12.0 | 2026-12-13 | 批注附件（用户定）：`AnnotationComment.attachments`、`CommentAttachment`，三条批注路由的请求体带 `attachments`；有附件时正文可以为空。每条最多 6 个、单个 ≤ 2 MiB，地址只收 data:、http(s): 和站内路径。迁回时宿主先上传文件再传地址 |
| 1.11.0 | 2026-12-12 | 评审结果事件（用户定）：`REVIEW_VERDICTS`、事件 `review.recorded`；工作室多出「评审」报告卡片。规则见 `src/core/orchestrator.ts`、`studio.ts` |
| 2.0.0 | 2026-12-13 | 改名（用户定，工单 T-0067）：只读文档让出 `Document*`——`DOCUMENT_KINDS / DocumentKind → GENERATED_DOC_KINDS / GeneratedDocKind`、`DocumentSummary / DocumentView → GeneratedDocSummary / GeneratedDocView`、`documentList / documentView / DocumentsInput → generatedDocList / generatedDocView / GeneratedDocsInput`、`documents.ts / documents.test.ts → generated-docs.ts / generated-docs.test.ts`、`GET /documents（/:docId）→ GET /generated-docs（/:docId）`、列表响应字段 `documents → docs`；work item → document——`WorkItem* / WORK_ITEM* / …WorkItem… → Document* / DOCUMENT* / …Document…`、`workItem… / workItemId → document… / documentId`、事件 `workitem.* → document.*`、工具 `cowork_work_item / CoworkWorkItem* → cowork_document / CoworkDocument*`、路由 `/work-items… / :workItemId → /documents… / :documentId`、文件名 / CSS 类名 / testid 的 `work-item` / `workitem → document`。`docId` 与界面中文不变 |

面板连接状态显示「协议 x.y.z」（hello 里的 `protocolVersion`）；改版本号要同时更新 `e2e/shell.spec.ts` 与 shell 截图基线。
