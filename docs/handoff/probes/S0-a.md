# S0-a 合盖休眠后的 schedule 补投

## 结论

会补投，而且**每个到期任务只补一次**：

- 一次性提醒（after / at）：到点未投递时，恢复后补投一次，然后转为 `inactive`。
- 重复提醒（every / daily / weekly / cron）：只补**最近一次**错过的 occurrence，不按错过次数连续补；下一次 occurrence 仍锚在原来的节奏上（固定间隔从已投递的那次起算）。
- 同一会话的多个到期重复提醒会合并成一条消息（批处理），不是每个任务一条。
- 宿主进程没在运行（退出/重启）时，插件初始化就会 `requestDrive()` 扫描并补投到期任务；运行中只是 Mac 休眠的话，`setTimeout` 在唤醒后触发同一次扫描。

补投次数由两个事实决定：`drive()` 只按 `scheduledAt <= now` 收集一次；重复任务用 `resolveRecurringOccurrence(record, now)` 把错过的历史折叠成最近一次。

## 证据

源码（tag `dsh-v0.2.1-rc.2`，运行中的构建）：

- `packages/schedule/schedule/src/runtime.ts:90` —— 到期集合 = `status === 'active' && Date.parse(scheduledAt) <= scanNow`，一次扫描只投一轮。
- `packages/schedule/schedule/src/runtime.ts:112` —— 重复任务投递前调用 `resolveRecurringOccurrence(member.record, now)`，即只取最近一次。
- `packages/schedule/schedule/src/runtime.ts:161` —— 单个 `setTimeout`，延迟 = `min(next - now, MAX_TIMER_DELAY_MS)`；唤醒后回调触发 `requestDrive()`。
- `packages/schedule/schedule/src/domain.ts:1130` —— `resolveRecurringOccurrence` 的定义。
- `packages/schedule/schedule/src/index.ts:140-163` —— 插件初始化时构造 runtime 并立即 `requestDrive()`，所以宿主重启后到期的持久化任务也会被扫描。

测试（同一 tag，作为行为定义）：

- `packages/schedule/schedule/tests/runtime.spec.ts:91` —— 「delivers one latest recurring occurrence after downtime and retains the fixed-rate next target」。
- `packages/schedule/schedule/tests/runtime.spec.ts:338` —— 「batches daily and fixed-rate occurrences in one Session after downtime」。
- `packages/schedule/schedule/tests/domain.spec.ts:357`、`daily.spec.ts:156`、`weekly.spec.ts:184` —— 长时间停机后只选最近一个 due date/occurrence，锚点仍在原节奏。

## 未核实

- **没有做真实合盖休眠实测**。结论来自定时器实现与 fake-timer 测试；macOS 睡眠会暂停 `setTimeout`、唤醒后补触发是标准行为，但 Electron/App Nap 下是否有额外延迟没有测。
- 如果补投时目标会话解析失败（例如 Web controller 还没就绪），0.2.1-rc.2 只记 warn，不自动重试；要等下一次 drive 触发（会话/管理操作或再次启动）。这条是源码推断，未构造失败场景实测。
- 多任务同时到期时逐条投递的间隔与限流没有实测。

确认方法：在隔离宿主建一个 2 分钟后的 `after` 提醒和一条 `every` 提醒，合盖 5 分钟再打开，看收件箱消息条数与 occurrence 时间。
