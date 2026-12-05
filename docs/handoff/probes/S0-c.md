# S0-c 子代理在 master 回合结束后与宿主重启后

## 结论

- **master 回合结束后**：能。子代理是持久会话（durable session），空闲时 `send_message` 会开启新回合；本会话实测里被中断后空闲的子代理收到消息就能继续工作。回合边界不影响消息投递。
- **宿主重启后**：能，走冷恢复。`resident`（内存里的活 Activation 表）是进程内的，重启后为空；`send_message` 发现目标不在 resident，就 `coldResume`：从会话持久化读回子代理会话 → 校验 descriptor 是 `continuable` → 校验血缘（父会话）→ `agents.resume` 恢复子代理并投递新回合。
- 条件（缺一不可）：
  1. 发送方是活着的父/祖先会话（master 会话已恢复）；
  2. 子代理是 continuable（`subagent_fork` 创建的是；一次性 `subagent` 不是）；
  3. 子代理的会话日志还在，session persistence 后端可用；
  4. 血缘与父会话记录能对上。
- 不满足时会报 `NOT_RESUMABLE` / `unavailable`，不会静默丢消息。

## 证据

源码（tag `dsh-v0.2.1-rc.2`，运行中的构建）：

- `packages/subagent/tool-subagent-control/src/index.ts:29-44` —— `send_message` 描述：「A working agent receives it at its next step; an idle agent starts a new turn with it.」
- `packages/subagent/subagent/src/manager.ts:530-536`（注释）+ `:543-570`（`sendMessage`）—— 「A missing direct child cold-resumes through the ordinary continuation lifecycle」。
- `packages/subagent/subagent/src/manager.ts:1230-1250` —— `deliverToChild` → `deliverFollowup`：目标不在 resident 就走 `coldResume`。
- `packages/subagent/subagent/src/manager.ts:1326-1360` —— `coldResume`：`observeSession` 读持久化会话、`authorizeLineage` 校验父会话、descriptor 必须是 `continuable`，失败抛 `NOT_RESUMABLE`。
- `packages/subagent/subagent/src/manager.ts:68-90` —— 冷恢复从持久化加载创建输入，不重新抓父级策略；`:131` —— `resident` 注释明确「Process-local, never durable」。

测试（同一 tag）：

- `packages/subagent/tool-subagent-control/tests/tool-subagent-control.spec.ts:236` —— 「cold-resumes a settled child and reports delivery」：子代理结束后再 `send_message`，冷恢复并把新消息写入同一会话。
- 同文件 `:373` —— 中断后排队消息保留、下一次唤醒投递。

本会话实测（2026-12-05）：

- 子代理被 `interrupt_agent` 中止后处于空闲，`send_message` 唤醒它并收到 `after-interrupt` 回复；说明「空闲/回合结束后继续」这条链路在当前宿主可用。
- 宿主重启没有做实测（不能在用户正在用的宿主上重启）。

## 未核实

- **真实宿主重启后的冷恢复没有实测**。依据是源码路径 + 同 tag 的 cold-resume 测试；重启后 master 会话需先恢复，这一步由用户重开会话完成。
- 中断时 `keepInbox` 保留的排队消息跨宿主重启是否恢复：源码里 inbox 有持久化事件（`agent/inbox/spliced`），但没有构造「中断 → 重启 → 唤醒」的完整链路。
- `subagent`（一次性）子代理明确不可恢复；如果直接父会话被归档，冷恢复也应失败，未实测。
