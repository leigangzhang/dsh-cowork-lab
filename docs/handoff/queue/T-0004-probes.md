---
id: T-0004
title: P0 剩余探针：S0 三项与右侧栏三项
from: claude
to: dsh
kind: recon
phase: P0
status: claimed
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

## 评审
