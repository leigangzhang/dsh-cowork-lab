---
id: T-0015
title: 侦察：休眠与宿主重启后定时器的行为，对照看门狗设计稿
from: claude
to: dsh
kind: recon
phase: P2
status: accepted
writeSet: [docs/handoff/probes/P2-a.md]
accept: [npm run handoff -- check]
dependsOn: []
created: 2026-12-05
---

## 目标

P0 留下的两项实测，P2 开工前要补；外加一项对照。结果写进新文件 `docs/handoff/probes/P2-a.md`（结构同 `probes/S0-c.md`：结论 → 证据 → 本会话实测），每条结论标明来源是源码、日志还是实测。

1. **休眠与唤醒**：宿主 `ctx.interval` 与 `ctx.schedule` 在机器睡眠后醒来时怎么表现：interval 是补跑错过的次数、只跑一次，还是从醒来时重新计时；schedule 到点时机器在睡，醒来后是否补触发、触发几次。看门狗按墙钟算时限，所以也要说明醒来后第一个 tick 看到的 `now` 与 `lastEventAt` 的差会不会造成误报（例如睡 2 小时后所有在跑任务都被判 stalled）。
2. **宿主重启后的冷恢复**：插件进程重启后 interval 要重新注册（我们按定时器表重建）；schedule 是否由宿主持久化、重启后是否还在；`session/list` 在重启后能否立刻列出原来的主题会话及其 running 状态、`lastEventAt`；待决审批在重启后是否还挂着、能否从 session/list 或别的接口读到（看门狗新加的 `ObservedSession.pendingApprovalSince` 需要这个数据源）。
3. **对照设计稿**：读 ee194f02 场景目录里的 `session-watchdog-design.md`（R1–R11、冷却、每小时最多 3 次注入、审批期间不注入、先 dry-run），逐条对照 `src/core/watchdog.ts` 文件头的规则，列出设计稿有而规则里没有、或两边不一致的条目（每条一行：设计稿条目 → 规则现状 → 建议）。不改规则和用例，由 Claude 决定。

## 约束

- 只读：读宿主源码、读 `~/.dsh` 会话日志（只读，解压副本用完即删）；不在 deepseek-harness 里运行命令，不改宿主源码，不读凭据和 profile。
- 不要真的让机器睡眠或重启宿主；需要实测才能定的，写明「待用户实测」和建议的操作步骤，由 Claude 转给用户。
- 只写 `docs/handoff/probes/P2-a.md` 和本工单。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 交付物：新建 `docs/handoff/probes/P2-a.md`（结论 → 证据 → 本会话实测）。提交 `4fb4a66`。
- 覆盖：
  - 休眠/唤醒：`ctx.interval` 是 `setInterval` 包装，醒来只补一次、不补跑历史周期；`ctx.schedule` 持久化、醒来/重启后按 due 扫描补投一次，重复任务只补最近一次；看门狗第一 tick 会因墙钟跳变误报，报告给了“恢复 tick 抑制 + overrun 活跃时间”建议。
  - 冷恢复：interval 进程内、需重建；schedule 由宿主持久化并在启动时 `requestDrive()`；`session/list` 重启后能列出会话，但冷会话 `running` 恒 false、没有 `lastEventAt`（`updatedAt` 不是最后事件时间）；待决审批没有持久化状态，重启后只剩未配对的 `approval/asked`，`pendingApprovalSince` 不能从 `session/list` 直接取；另记了“打开回合在下一条输入到达时才补 `turn/end interrupted`”。
  - 对照设计稿：R1、R2、R3、R6–R11 规则没有；R4 审批 2 vs 3 分钟且只提醒一次；R5 停滞 15 vs 10 分钟且不看后台作业/用户交互；注入冷却 10 vs 5 分钟；规则多出 stale_dispatch / silent_idle / policies_behind / 超限 mark_suspect。每条一行，建议已写进报告。
- 证据来源：运行中的宿主是 dsh 0.2.1-rc.2；源码按 tag `dsh-v0.2.1-rc.2` 取行号。日志扫了 `~/.dsh/sessions` 下 1142 个会话，只读事件类型和时间，未落盘解压副本；实测用 `SIGSTOP` 冻结 6 秒验证 interval 只补一次。真实合盖与真实重启按约束未做，报告里写了「待用户实测」的操作步骤。
- 验收（accept：`npm run handoff -- check`）：

```text
✓ 23 张工单，格式与写集合检查通过
```

- diff 摘要：只新增 `docs/handoff/probes/P2-a.md`；未改宿主源码、未改规则/用例/协议，未读凭据或 profile。
- 协议缺口 / 用例异议：无规则用例异议。协议缺口已写进报告：`ObservedSession.pendingApprovalSince` 没有现成数据源，且 `ask_user_question` / 计划批准这类用户等待没有对应字段；是否扩成 `pendingInteractionSince` 需 Claude 决定（另开 protocol-gap 或由 P2 决定）。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

- MCP 第 1 轮（DSH 会话 9d579b28）。写集合合规：只新增 `docs/handoff/probes/P2-a.md`。
- 结论采纳：interval 醒来只补一次、schedule 由宿主持久化并补投一次；墙钟跳变会让醒来 / 重启后的第一 tick 误报；冷会话 `running:false` 且没有 lastEventAt；待决审批不持久化，重启后只剩孤儿 `approval/asked`。
- 决定（写进 P2.md）：启动与唤醒宽限做成纯函数 `watchdogTickMode`，宽限 tick 按 dry-run 跑；ledger 按模式分开计（T-0024）；审批告警阈值对齐设计稿改为 3 分钟；停滞 15 分钟、冷却 10 分钟保持；审批告警只进收件箱一次，不重复提醒（收件箱本身常驻）；R1–R3、R6–R11 不进 evaluateLeases；`ask_user_question` / 计划批准挂起记为协议缺口，P2 只做审批。
- 待用户实测（合盖、重启）留到迁回宿主时做，不阻塞 P2。
