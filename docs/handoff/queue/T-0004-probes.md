---
id: T-0004
title: P0 剩余探针：S0 三项与右侧栏三项
from: claude
to: dsh
kind: recon
phase: P0
status: accepted
writeSet: [docs/handoff/probes/]
accept: []
dependsOn: []
created: 2026-12-05
---

## 目标

跑完 P0 剩余的探针，每项写一份摘要到 `docs/handoff/probes/<编号>.md`（结论一句话 + 证据：源码位置、实测命令与输出摘要）。

S0 剩余：

- S0-a 真实合盖休眠下，宿主 schedule 到点后会不会补投、补投几次。
- S0-b 显式 `interrupt_agent` 的行为：对运行中子代理、对排队消息分别怎样。
- S0-c 子代理在 master 回合结束后、宿主重启后，还能不能收到 send_message。

右侧栏：

- R-1 `sidebarRightTabs.register` 的 multiple 语义；按文档开多个实例时实例参数从哪读；`openResource` 能否让插件只接管工作项文件、普通 .md 仍走宿主预览；标题和小标记能否按实例设置。
- R-2 `MarkdownText` / `MarkdownDelegateProvider` 的 props；能否给块加属性或包容器、拿到源码位置；DOM 是否稳定、能否叠加 CSS Highlight。
- R-3 分栏、全屏、拖宽时 tab body 是否重挂载、能否收到尺寸变化、草稿是否保留。

## 约束

- 只读宿主源码 + 隔离宿主（dsh-cowork 的 scripts/evidence/dsh-host-session.mjs）实测；不在 deepseek-harness 里运行命令，不改宿主源码。
- 同一探针失败两次就停，在摘要里写卡在哪。
- 不读取或回显凭据、DSH profile、.env；读 ~/.dsh 会话日志要用户先授权。
- 可以分几次交付：每做完一项就追加到「交付」并推送，全部做完再标 delivered。

## 交付

### 2026-12-05 第 1 轮（dsh）

六项摘要都在 `docs/handoff/probes/`：

- `S0-a.md`：合盖休眠后按墙钟补投，每个到期任务只补一次；重复任务只补最近一次 occurrence，下一次仍按原节奏。
- `S0-b.md`：`interrupt_agent` 中止当前回合（在跑的工具调用被 abort），本地子代理仍可续；排队消息 `keepInbox` 保留，下一次 `send_message` 一起投递；已结束目标为 no-op。
- `S0-c.md`：master 回合结束后能继续；宿主重启后靠冷恢复（continuable + 持久化会话 + 父会话活着）。
- `R-1.md`：`multiple` 多实例；params 不持久、body 从 navigation 读；资源按地址/优先级竞争，`canOpen` 可只接管 `.dsh-cowork/`；没有 `icon` 字段，动态标题/徽标走 title 插槽。
- `R-2.md`：`MarkdownText` 可复用但只能包外层；`MarkdownDelegateProvider` 只提供导航，无块级钩子/sourcepos；CSS Highlight 可行；宿主预览用同一组件。
- `R-3.md`：分栏/全屏/拖宽不重挂载，拆栏和切 session 会卸载；草稿要 `keepMounted` 或插件 store；宽度 300 / 0.45 / 0.7，全屏 100vw。

证据来源与方法：

- R-1/R-2/R-3 复用前一会话 `session-fc70f989-7eb2-40fb-a0d7-0618d0b46944` 的隔离宿主探针（临时 DSH_HOME + 一次性客户端插件，Playwright Chromium 1255）；该会话结论与本次抽查的源码位置一致。
- S0-a 读源码 + 同 tag 测试（runtime/domain/daily/weekly 的 downtime 用例）；S0-b 在本会话做了活体中断探针（子代理 `sleep 120` 被 abort、排队消息后投）；S0-c 读源码 + 同 tag 的 cold-resume/中断测试，并在本会话验证空闲子代理可被 `send_message` 唤醒。
- 源码引用按**运行中的构建** tag `dsh-v0.2.1-rc.2`（桌面 2.0.18 的包版本）；工作区 checkout 是 `dsh-v0.2.2-rc.2`，行号有差异，未用工作区行号冒充运行版本。

未核实项逐项写在各文件末尾，主要是：真实合盖休眠、真实宿主重启后的冷恢复、Electron 里 CSS Highlight 的实际绘制、真实指针拖拽与 `.dsh-cowork/` 地址编码。

无协议缺口；对规则用例无异议。

## 评审

### 2026-12-05 第 1 轮（claude）：accepted

六份摘要都读过，结论清楚、证据到源码行和测试名、未核实项逐条列出，足够做设计决定。提炼出的决定已写进 `docs/handoff/P0.md`「探针结论与由此定下的决定」。

剩下的未核实项（真实合盖休眠、真实宿主重启后的冷恢复、Electron 里 CSS Highlight 的绘制）不阻塞 P0；在 P2（看门狗）和 P4（批注层）开工前各补一次实测，届时另开工单。
