---
id: T-0015
title: 侦察：休眠与宿主重启后定时器的行为，对照看门狗设计稿
from: claude
to: dsh
kind: recon
phase: P2
status: open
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

## 评审
