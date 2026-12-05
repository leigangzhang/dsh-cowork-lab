# P2-a 休眠与宿主重启后定时器的行为，对照看门狗设计稿

结论分三块：休眠与唤醒（一）、宿主重启后的冷恢复（二）、对照 `session-watchdog-design.md`（三）。每条结论标了来源：**[源码]**、**[日志]**、**[实测]**；只有真实合盖 / 真实重启才能定的放「待用户实测」。

## 一、休眠与唤醒

### 结论

1. **`ctx.interval` 在唤醒后只触发一次，不补跑错过的次数。** [源码][实测]
   - `ctx.interval` 就是 Node `setInterval` 的包装，没有墙钟对账或补跑逻辑（`vendor/timer/src/index.ts:64`）。
   - 当前宿主用 Node v22.22.1、libuv 1.51.0（`node -p process.versions.uv`；宿主启动日志的 `nodeVersion` 同为 v22.22.1）。darwin 上 libuv 的 `uv__hrtime` 用 `mach_continuous_time()`，这个时钟在系统睡眠期间继续走（libuv 1.51.0 `src/unix/darwin.c:60-62`）。
   - 所以睡 2 小时醒来后：60 秒的 interval 已经“严重过期”，事件循环恢复时 `uv__run_timers` 把它放进一次就绪队列、只调用一次；`uv_timer_again` 以当前 loop time 重新起算下一个周期（libuv 1.51.0 `src/timer.c:192-193`）。不会连续触发 120 次。
   - [实测] 用 `SIGSTOP` 把进程冻结 6 秒模拟“进程停住”，1 秒 interval 的 tick 3 在恢复瞬间只触发一次（8.19 秒），之后回到 9.19、10.19……；见「本会话实测」。
2. **`ctx.schedule` 到点时机器在睡，醒来后补触发一次；重复任务只补最近一次。** [源码]（沿用 S0-a 结论，0.2.1-rc.2 的实现一致）
   - 任务持久化在 `schedule` storage domain，启动时打开（`packages/schedule/schedule/src/index.ts:125`），runtime 建好后立即 `requestDrive()`（同文件 `:163`）。
   - `drive()` 一次扫描所有 `scheduledAt <= now` 的任务（`runtime.ts:90`）；重复任务用 `resolveRecurringOccurrence(record, now)` 折叠到最近一次（`:112`）；下一次到点用单个 `setTimeout`，延迟上限 `MAX_TIMER_DELAY_MS`（`:161-162`）。睡着期间到期的任务在醒来后的下一次 drive 里只投一轮。
   - 宿主进程不在运行时，下一次启动的 `requestDrive()` 就是同一套扫描，所以重启后也会补投；区别只是“睡醒”还是“重启”。
3. **看门狗的第一 tick 会看到墙钟跳变，若不处理会误报。** [源码]
   - `evaluateLeases` 用 `now` 减 `lastProgressAt` / `lastEventAt` / `startedAt` 算墙钟；睡眠时间会被算进去。睡 2 小时后第一个 tick 上：
     - `stalled`：`running` 的 assignment 的 `lastProgressAt` 还是睡前，差值 ≥ 15 分钟 → 产生 `status_query`，向会话注入一次。
     - `silent_idle`：会话不在跑、`lastEventAt` 是睡前 → 差值 ≥ 10 分钟 → `status_query`。
     - `overrun`：`startedAt` 到 `now` 的墙钟包含睡眠时间；睡 2 小时可能把 180 分钟的 `startToDoneMinutes` 直接顶过去 → `alert`，尽管这 2 小时没有任何工作。
     - `approval_pending`：审批是睡前挂起的，醒来时确实已经挂了很久；告警本身不算误报，但用户刚睡醒就会看到一批条目。
   - 根因是看门狗只有墙钟，没有“活跃时间”概念；`evaluateLeases` 又是纯函数，不知道中间发生过睡眠。
4. **建议：在调用方做一次“恢复 tick”抑制，不改 `evaluateLeases` 的纯函数性。** [建议]
   - 调用方持久化 `lastTickAt`（墙钟）。每个 tick 先算 `gap = now - lastTickAt`；若 `gap > max(2 × watchdogTickSeconds, 2 分钟)`，视为刚唤醒：只写一条 `watchdog.resumed`（或日志）并**跳过这一轮 `evaluateLeases`**，然后照常更新 `lastTickAt`。
   - 跳过一轮后，下一 tick 仍会看到同样的旧 `lastProgressAt`，所以还要决定是否把“睡眠时间”从租约计时里扣掉。可选做法（按侵入性从小到大）：
     a. 唤醒后对每个活跃 assignment 把 `lastProgressAt` 重置为 `now`（不改任务状态，只重置计时基线）；
     b. 在 `WatchdogInput` 加 `resumedAt` / `suppressedKeys`，由 Claude 改接口；
     c. 单独累计“活跃墙钟”用于 overrun，睡眠不计入。
   - **overrun 最需要 (c) 或等价处理**：它按 `startToDoneMinutes` 做墙钟上限，睡眠会直接造成误报；其他信号至少还有 60 秒后的重新评估机会。
   - 不要在 `evaluateLeases` 里读时钟或读进程 uptime；保持 `now` 由调用方注入，恢复判定也放在调用方。

## 二、宿主重启后的冷恢复

### 结论

1. **`ctx.interval` 不持久化，重启后必须由插件重新注册。** [源码]
   - `ctx.interval` 用 `ctx.effect(() => { const timer = setInterval(...); return () => clearInterval(timer) })`（`vendor/timer/src/index.ts:64`），handle 只活在当前进程；插件重载 / 宿主重启后旧 handle 不存在，`effect` 清理时 `clearInterval`。
   - 我们按“定时器表重建 interval”的计划是对的。重启后不需要补跑错过的 tick：第一 tick 直接按当前快照评估即可；漏掉的租约检查由 `reconcile()` 补。
2. **`ctx.schedule` 由宿主持久化，重启后仍在，并会自动补投。** [源码]
   - 任务在 `schedule` storage domain（`packages/schedule/schedule/src/index.ts:125`），启动初始化里 `runtime.requestDrive()`（`:163`）；到期扫描和“重复只投最近一次”见上一节。
   - 所以插件自己的定时器表不需要重建 schedule 行；但插件若缓存了 `schedule` 的 due 时间，重启后要以宿主返回为准重新对账。
3. **`session/list` 重启后能立刻列出原来的会话，但冷会话的 `running` 一律是 false，且没有 `lastEventAt`。** [源码]
   - `ApiSessionList.list()` 先读 `sessionQuery.listSessions()`，把持久化头和内存里的活会话合并（`packages/api/session-controller/src/list.ts:132-165`）；冷会话走 `summarizeCold()`。
   - 冷会话摘要固定 `running: false`、`agentAvailable: false`（`list.ts:167-177`）。`running` 表达的是“当前有没有活着的 Agent”，不是“宿主停止前它是否在跑”，所以重启后分不清“本来空闲”和“运行到一半被重启打断”。
   - 摘要里的 `updatedAt = max(header.createdAt, lastPromptAt)`（`list.ts:349`），**不是 `lastEventAt`**；`SessionSummary` 也没有最后事件时间字段。要拿最后事件时间，只能读会话日志：`sessionQuery.load(sessionId)` 支持冷读（`packages/session-query/session-query/src/corpus.ts:98`），或插件在运行期用 `session/event` 自己记。
   - 看门狗若在重启后立刻用“冷会话 + 旧 `lastEventAt`”评估，会把所有在跑的 assignment 判成 `silent_idle`（`lastEventAt` 旧、会话 `running:false`），甚至按 `stalled` 询问。**建议启动后先跑 `reconcile()`，并给一个启动宽限 tick（例如 60–120 秒）；在这之前不产生时限信号。** 是否把“`agentAvailable:false`”当作“会话未附着、暂不评估”也要定；协议里的 `ObservedSession` 目前没有这个字段。
4. **待决审批在重启后不会“还挂着”，只留下一条没有配对的 `approval/asked` 审计事件。** [源码]
   - `approval.request()` 先 append `approval/asked`（`packages/interaction/user-approval/src/index.ts:225`），等待 answerer 的 Promise 返回后再 append `approval/decided`（`:232`）。
   - 待决请求本身是进程内的 Promise / waterfall，没有持久化投影；宿主重启后没有活着的 `approval/request`，工具调用也已结束，所以旧 `approval/asked` 是**孤儿审计事件**，不是还能回答的审批。
   - `session/list` 和现有投影都没有“待决审批”字段；`approvalState` 投影只记 policy 和 turnOpen。因此 `ObservedSession.pendingApprovalSince` **不能从 session/list 直接拿到**。
   - 可选数据源：
     a. 运行期订阅 `session/event` 的 `approval/asked` / `approval/decided`，插件自己维护每个会话的 pending 时间（只能覆盖本进程生命期）；
     b. 启动时对关注的会话 `sessionQuery.load()` 冷读，找最后一条未配对的 `approval/asked`。这能恢复“有审批未决”的事实，但**不能恢复审批本身**；它应当喂给 `reconcile()` 作为“孤儿回合 / 中断的回合”，而不是当作可回答的 `approval_pending`。
   - 同类问题不止审批：`ask_user_question`、`exit_plan_mode`（计划批准）也是“回合挂在用户输入上”。日志里最长的回合内空档就是这些用户等待（见下），而协议目前只有 `pendingApprovalSince` 一个入口。建议 Claude 考虑把字段扩成 `pendingInteractionSince` + `pendingInteractionKind`，或在 P2 只做审批、其余交给对账。
5. **长空档后的打开回合是“懒回收”：下一条用户消息到达时才补 `turn/end`，不是空档结束当下自动补。** [日志]
   - 日志样本：`session-d47e` 的 turn 91，`step/end` 停在 09-21 05:30:02，之后 18.8 小时没有任何事件；下一条用户消息在 09-22 00:19:36 到达时，宿主先写 `turn/end { reason: { kind: 'interrupted' } }`，再 `turn/start` 开新回合。18.8 小时里宿主是否完全没运行无法从会话日志单独证明（也可能只是没有新输入），但这个样本至少说明**打开回合可以在没有事件的情况下跨很久，回收发生在下一次输入时**。
   - 所以冷读出来的会话可能仍然“turn 打开”（`approvalState.turnOpen = true`），但实际没有 Agent 在跑。**不能把 `turnOpen` 当作 running，也不能据此产生 `approval_pending`。** 重启后的对账要把“turn 打开 + 长时间无事件 + 没有活 Agent”当作中断回合处理。
6. **重启后第一 tick 的处置建议** [建议]
   - 先 `reconcile()`：`listSessions` + 持久化日志的 `lastEventAt` + 插件的 assignment / 评审 / 定时器表比对，产生 `watchdog.signal`，按阶梯处理。
   - 给启动宽限（例如 2 个 tick）；宽限内只记录信号，不注入、不回收。
   - 对 `agentAvailable:false` 且 assignment 为 `dispatched` 的，先尝试 `sessionController.resolveAgent()` 附着；附着失败再走 `lost_session` / `stale_dispatch`，不要一上来就 `reclaim`。

## 三、对照 `session-watchdog-design.md`（R1–R11、冷却、注入上限、审批、dry-run）

设计稿在 `~/.dsh` 外的用户工作目录（`/Users/ray/dsh-playgroud/dsh-config/session-watchdog-design.md`），本次只读。规则现状以 `src/core/watchdog.ts` 文件头为准。

| 设计稿条目 | 规则现状 | 建议 |
|---|---|---|
| R1 轮询等待：`bash` 里 `sleep 30+` 或循环 `gh pr checks` | 无。`evaluateLeases` 只看租约时间和会话状态，不看工具调用 | 属实时会话巡检，不进确定性看门狗；要做就在 `session/event` 上另做检测器 |
| R2 盲目重试：同一命令失败 2 次且期间没改文件 | 无 | 同上，需要工具调用历史 |
| R3 环境阻塞反复：`BLOCKED-ENV` / 预算退出码 3 累计 2 次 | 无 | 同上 |
| R4 审批悬挂：3 分钟没有 `approval/decided`，每 15 分钟提醒一次、最多 4 次，只提醒不注入 | 有 `approval_pending`：2 分钟（`APPROVAL_ALERT_AFTER_MINUTES`）进收件箱一次，`handledKeys` 去重后不再重复，不注入 | 阈值 2 vs 3、是否重复提醒（最多 4 次）要 Claude 拍板；重复提醒需要告警计数 / 重开条目，`handledKeys` 的布尔去重不够 |
| R5 停滞：回合进行中 10 分钟没有新事件，且没有运行中的后台作业 | 有 `stalled` / `silent_idle`：按 assignment 的 `heartbeatMinutes`，默认 15 分钟；不看后台作业，也不看 `ask_user_question` / 计划批准这类用户等待 | 把“有后台作业”和“有用户交互挂起”并入不计时；10 vs 15 分钟对齐。审批之外的用户等待是当前规则的真实盲区（日志里最长空档全是这类） |
| R6 写已废止的过程文件 | 无 | 内容规则，不进看门狗 |
| R7 仓库开关 / 越权合并命令 | 无 | 同上 |
| R8 上下文过大 | 无；`evaluateLeases` 不读 contextTokens | 可放进 `reconcile()` / 周期摘要做低频告警，依赖 `session/list` 的 `tokenUsage` 投影（冷会话也有缓存值） |
| R9 git 身份异常 | 无 | 需要命令 / 提交历史，另做检测器 |
| R10 密钥外泄风险 | 无 | 同上 |
| R11 偏离意图（LLM，低频） | 无 | 属“判断在模型”的可选组件，不进确定性看门狗 |
| 冷却：每条规则每会话有冷却；一次注入后 5 分钟内不再注入其他规则 | finding key 去重 + 同一会话注入冷却 10 分钟（`INJECTION_COOLDOWN_MINUTES`）；alert 不受冷却 | 5 vs 10 分钟要拍板；按 key 与按“规则+会话”的粒度不同，若要严格对齐需在 finding 里带规则号 |
| 频率上限：每会话每小时最多 3 次注入；超出后设计稿没写动作 | `INJECTIONS_PER_HOUR = 3`；超出不再注入、直接 `mark_suspect` | 保留本仓库的“超出即上报”决定；设计稿未定义，属新增 |
| 审批期间不注入 | 一致：`pendingApprovalSince` 非 null 时第 3 步之后全部跳过，只可能产生 `approval_pending` alert | 一致 |
| 先 dry-run，再切 steer | 规则层不做模式；文件头写明 dry-run 由调用方实现，P2 默认先开 | 一致；模式开关和 `watchdog_status` / `watchdog_mode` / `watchdog_mute` 属工具面，另开工单 |
| 只读、不代答、不批准审批 | 一致：只产生 finding，`approval_pending` 是 alert | 一致 |
| 作用域：只盯 `cwdPrefixes` 下的会话 | 规则不判断作用域；调用方传入哪些 plans / assignments 就评估哪些 | 一致于分层，作用域留在调用方 |
| tick 60 秒 | 规则不硬编码；`now` 由调用方注入，`DEFAULT_RUN_PARAMS.watchdogTickSeconds = 60` | 一致 |

**设计稿有而规则没有的，集中在 R1、R2、R3、R6–R11**：这些都需要工具调用 / 命令历史或上下文，不适合放进只读租约快照的 `evaluateLeases`。**两边不一致的数值**：审批 2 vs 3 分钟、停滞 15 vs 10 分钟、注入冷却 10 vs 5 分钟、审批提醒 1 次 vs 每 15 分钟 4 次。**规则比设计稿多的**：`stale_dispatch`、`silent_idle`、`policies_behind` 三个信号；注入超限直接 `mark_suspect`；`approval_pending` 进收件箱而不是系统通知。

## 证据

源码（运行中的宿主是 dsh 0.2.1-rc.2，以下行号按 tag `dsh-v0.2.1-rc.2` 取；当前 checkout 的 main 行号略有偏移）：

- `vendor/timer/src/index.ts:57-68` —— `ctx.interval` 的回调分支就是 `setInterval`，并由 `ctx.effect` 清理。
- `packages/schedule/schedule/src/index.ts:125` —— 启动时打开持久化的 `schedule` domain；`:163` —— runtime 建好后立即 `requestDrive()`。
- `packages/schedule/schedule/src/runtime.ts:90` —— 到期集合；`:112` —— 重复任务只取最近一次 occurrence；`:161-162` —— 单个 `setTimeout`，上限 `MAX_TIMER_DELAY_MS`。
- `packages/api/session-controller/src/list.ts:132-165` —— `session/list` 合并持久化与活会话；`:167-177` —— 冷会话 `running:false` / `agentAvailable:false`；`:349` —— `updatedAt` 取 `createdAt` 与 `lastPromptAt` 的较大值，不是最后事件时间。
- `packages/session-query/session-query/src/corpus.ts:98` —— `load()` 可冷读会话日志。
- `packages/interaction/user-approval/src/index.ts:225`、`:232` —— `approval/asked` / `approval/decided` 成对写入；待决状态只在内存 Promise 里。
- libuv 1.51.0 `src/unix/darwin.c:60-62` —— `uv__hrtime` 用 `mach_continuous_time()`（睡眠期间继续走）。
- libuv 1.51.0 `src/timer.c:176-194` —— `uv__run_timers` 每个到期 timer 只入队一次；`uv_timer_again` 按当前 loop time 重排，不补跑历史周期。
- 宿主启动日志（`~/.dsh/logs/startup-*.log` 头部）：`dshVersion: 0.2.1-rc.2`、`nodeVersion: v22.22.1`、`platform: darwin`、`arch: arm64`。

日志：

- 扫描 `~/.dsh/sessions` 下全部 1142 个会话的 `session.v4.jsonl.zstd`，只读事件类型和时间，不读正文；未落盘解压副本。
- 回合内 ≥ 10 分钟的空档共 112 处。最长的几处大多是**等用户**，不是睡眠：`ask_user_question` 702.9 分钟、`approval/asked → approval/decided` 688.3 分钟、`ask_user_question` 644.7 分钟、`exit_plan_mode` 20.4 分钟；另有一个 1129.6 分钟的 `step/end → 新用户消息` 空档，下一条消息到达时宿主补写 `turn/end interrupted` 再开新回合（见第 2 节第 5 条）。
- 审批空档里有两处与设计稿 W3 对得上：688.3 分钟（11-08 07:27 → 18:55，`agent_teams_delete`，被拒）和 340.7 分钟（12-03 12:20 → 18:01，5.7 小时，就是设计稿里 12:10–18:01 那次）。这两处证明 R4 的问题真实存在，但没有提供“睡眠中回合”的样本。
- 没有找到可唯一归因于合盖睡眠的空档：长空档都能对上审批、`ask_user_question`、`exit_plan_mode` 或后台作业等待。**所以“睡眠中回合”的行为只能靠源码 + 冻结实测 + 待用户实测，不能从现有日志证实。**

## 本会话实测

1. **进程冻结（模拟“进程停住”，不是真实合盖）** [实测]：

   用 `SIGSTOP` 把一个每 1000ms 打点的 Node 进程冻结 6 秒再 `SIGCONT`（Node v22.22.1 / libuv 1.51.0，macOS arm64）：

   ```text
   {"tick":1,"wallDelta":1003,"monoDelta":1002}
   {"tick":2,"wallDelta":2003,"monoDelta":2003}
   {"tick":3,"wallDelta":8188,"monoDelta":8188}
   {"tick":4,"wallDelta":9191,"monoDelta":9190}
   {"tick":5,"wallDelta":10191,"monoDelta":10191}
   {"tick":6,"wallDelta":11193,"monoDelta":11193}
   ```

   冻结约 6 秒（2.2s → 8.2s）只补了 tick 3 一次，墙钟差 6.2 秒；之后恢复 1 秒节奏。没有 6 次补跑。`performance.now()` 与 `Date.now()` 同步跳变，说明两者都包含冻结时间。

2. **日志统计** [实测]：1142 个会话、112 处回合内 ≥10 分钟空档；分类见上。脚本只读 zstd 流，不写解压文件。

3. **未做真实合盖 / 真实重启**：按工单约束不做。下面的操作步骤留给用户。

## 待用户实测

### A. 真实合盖 5–10 分钟

建议在隔离环境做，不要动正在跑任务的宿主：

1. 在一个临时 DSH 会话里让插件（或一个临时 Node 脚本）每 60 秒打一条 `{ wall: Date.now(), mono: performance.now(), tick }` 到日志文件；同时用 `schedule` 建一条 `every 60s` 的提醒。
2. 发起一个会持续 10 分钟以上的回合（例如后台跑一个 `sleep 600` 的 bash 作业），让看门狗有一个 `running` 的 assignment。
3. 合盖 5–10 分钟再打开，等 30 秒。
4. 看四件事：
   - interval 日志在唤醒后是不是只多一条、然后恢复 60 秒间隔；
   - `every 60s` 提醒是不是只补一条（不是每条错过都补）；
   - 看门狗第一 tick 产出了哪些 finding（预期会有一个 `stalled` / `silent_idle`，以及可能一个 `overrun`）；
   - 如果有恢复抑制，第一 tick 是否被跳过。
5. 把日志时间段和结果贴回本文件。

### B. 宿主重启

1. 让一个回合跑到一半，并在其中触发一次需要审批的操作（或 `ask_user_question`），确认审批卡片出现。
2. 不回答，直接退出宿主（不是重启机器），再启动。
3. 看：
   - `session/list` 是否立刻列出原会话，`running` 与 `agentAvailable` 各是什么；
   - 审批卡片是否重新出现（按源码推断不会）；
   - 原会话最后一条 `approval/asked` 是否仍然没有配对的 `approval/decided`；
   - 到期的 `schedule` 任务是否补投一次、重复任务是否只补最近一次；
   - 看门狗重启后第一 tick 的 finding 是否符合“启动宽限”的预期。
4. 如果宿主支持，记录 `process.versions.node` / `process.versions.uv`，确认与 0.2.1-rc.2 的 Node 22 / libuv 1.51 一致。

## 未核实

- **真实合盖**（macOS / Electron / App Nap 下）的 interval 与 schedule 行为没有实测；结论来自 libuv 1.51.0 源码 + `SIGSTOP` 冻结实验。App Nap 可能让唤醒后的第一 tick 再延迟，但不改变“只补一次”的结论。
- **真实宿主重启**没有实测。`session/list` 的冷恢复、`schedule` 的启动补投、审批孤儿都是从 0.2.1-rc.2 源码推断；未构造“重启 → 重新附着会话 → 看门狗评估”的完整链路。
- **宿主实际运行的 libuv 版本**没有从进程内读到；只确认了 `nodeVersion v22.22.1` 和本机 Node 的 `uv 1.51.0`。如果 DSH Desktop 的 Electron 内置 libuv 更旧（早于 `mach_continuous_time` 的改动），睡眠期间时钟可能不走，表现会变成“醒来后还要等一个 interval 才 tick”，但墙钟跳变导致的误报仍然存在。
- `ObservedSession.pendingApprovalSince` 的数据源没有现成 API；第 2 节给的两种做法都未写代码验证。字段是否扩成 `pendingInteractionSince` 需要 Claude 定。
- 真实睡眠对 `ctx.schedule` 的补投条数没有实测；只有源码和 S0-a 的 fake-timer 测试。
