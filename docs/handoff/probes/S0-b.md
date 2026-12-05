# S0-b interrupt_agent 的行为

## 结论

- 对**运行中的本地子代理**：立即 `cancel({ kind: 'parent' })`，中止当前回合和正在跑的工具调用；子代理随后空闲，但会话仍存活，之后还能用 `send_message` 继续。
- 对**排队消息**：不丢。内部用 `cancel(..., { keepInbox: true })`，排队消息留在 inbox 里「停车」，不会自动恢复；下一条 `send_message` 唤醒时，排队的和新的消息一起被投递。
- 对**已结束/不存在**的目标：接受为 no-op，不会冷恢复它。
- 对自己、兄弟、无血缘关系者：拒绝（`cannot interrupt itself` / `not a live descendant`），目标不受影响。
- 对深层后代：任意活着的祖先都能中断，不只直接父级。
- 对**子代理再启动的子代理**：中断父级不会停它们，继续运行。
- 对外部执行（非本地 continuable 子代理）：中止后不能再收到后续消息。

## 证据

源码（tag `dsh-v0.2.1-rc.2`，运行中的构建）：

- `packages/subagent/tool-subagent-control/src/index.ts:75-110` —— 工具只校验调用者存在，授权交给 `ctx.subagents.interrupt(targetId, { kind: 'ancestor', agent: caller })`。
- `packages/subagent/subagent/src/manager.ts:183-225` —— `interrupt`：非 resident 目标直接 return；本地目标 `activation.handle.agent.cancel({ kind }, { keepInbox: true })`；外部目标 `controller.abort` 后 dispose。
- 同文件的工具描述（`index.ts:75-79`）写明「External executions stop permanently and cannot receive follow-ups. Subagents it started will keep running.」

测试（同一 tag）：

- `packages/subagent/tool-subagent-control/tests/tool-subagent-control.spec.ts:373` —— 中断运行中的直接子代理：`cancel` 只调用一次且带 `keepInbox: true`；排队消息留在 `inbox.nextStep`；再发一条 `send_message` 唤醒后，两条消息按序投递。
- 同文件 `:430` —— 深层祖先中断孙代理；`:468` —— 自己/兄弟/无关调用者被拒且目标未被 cancel。

本会话实测（2026-12-05，运行中的宿主，直接子代理）：

- 让子代理执行 `bash sleep 120`，运行中先 `send_message` 排队一条；约 10 秒后调 `interrupt_agent`。
- 子代理回报：`sleep 120` 以 `Error: tool call aborted` 中止，命令没有返回，`probe-step1-done` 未发出。
- 之后一条 `send_message` 唤醒它，它回复 `queued-reply` 与 `after-interrupt`，说明排队消息在中断后仍被处理、子代理仍可继续。

## 未核实

- GUI 的停止按钮（user 权威）与工具调用（ancestor 权威）在「是否保留 inbox」上是否完全一致，源码看是同一条 `keepInbox: true` 路径，但没有单独实测 user 入口。
- 中断瞬间正好有工具调用完成的竞态没有构造。
