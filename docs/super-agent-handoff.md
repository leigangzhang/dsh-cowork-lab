# Super-Agent 交接文档

更新：2026-12-06（P6 收尾）。新会话（Claude 或 DSH）先读本文，再按需读下面的「真相来源」，不要重读整个仓库或重新推导已定的决定。会话结束前把新决定和状态补进当前阶段的文档（见「阶段文档索引」），跨阶段的决定才写回本文。

本文的正本在 dsh-cowork-lab 仓库 `docs/super-agent-handoff.md`，Claude 和 DSH 共用；改动随提交推到 main，不再另存副本。

## 真相来源

- 架构文稿（Claude Doc）：https://claude.ai/artifact/VP2iwaHQHEHYDbXAMWA7Gc
  - 「架构」：结论、原则、总体架构、数据模型、关键流程、落地路线、风险
  - 「组件详细设计」：规划器、调度器、路由器、定时器、消息总线、跨主题交接、隔离与合并、用户中途插话、工具清单、动态重规划
  - 「调研与依据」：仓库现状、宿主能力、S0 结论、参考场景 ee194f02 实况、业界调研；子页「附录：调研提示词」
- 前端交互稿（Design 画布）：https://claude.ai/artifact/1dtUs2haFYnn1VpeumvUzE
  - 每块画板旁有便签：N1–N12 关键过程节点；M1–M14 Markdown 优化；D1–D9 图表；E1–E9 Excalidraw；S1–S5 右侧栏布局
- 插件仓库：leigangzhang/dsh-cowork，当前 main 53aab4c（PR #140）。界面入口见 docs/cowork-ui.md；UI 规则见 docs/ui/；设计记录见 docs/design/。
- 原型仓库：https://github.com/leigangzhang/dsh-cowork-lab（用户本机 ~/Workspace/dsh-cowork-lab）。规则见仓库 AGENTS.md，协议说明见 docs/protocol.md。

## 已定的架构决定

- 控制在插件、判断在模型：调度、路由打分、看门狗、对账、消息分发是确定性代码；只有拆解、重规划、例外决定调用模型。
- 五个组件：规划器（master 的子代理，按计划复用，只传增量，结果经 cowork_plan_submit 入库）、调度器、路由器、定时器（看门狗用 ctx.interval + storageDomain；需要 master 判断的定时才用 ctx.schedule）、消息总线（≠ 收件箱；只有需要决定的消息才写成收件箱条目）。
- 主题之间不互发消息，只通过 handoff、决策记录、项目公共文档经调度器和路由器交接。
- 合并下放：主题在 R5 合并锁内按合并许可自行合并（改动在 ownedScope 内、门禁全绿、head 评审 pass、低敏感）；跨主题交叉修改上报 master，二选一：排序或集成任务。
- 不自动重启宿主或中止回合；无响应先自动询问一次，仍无回应才上报。
- 用户中途插话分三类：授权/决定原话转发；长期规则写成 policies（rev+1）、能用配置强制就改配置、同步在跑会话；新需求交规划器出补丁。
- 新增工具：cowork_plan（propose/import/replan/policy/approve/pause/resume/cancel/status；replan 为 P5 加）、cowork_plan_submit、cowork_task_report、cowork_message、cowork_work_item（P5 加，主题对工作项 suggest / reply）。lab 里工具数不卡 5 个（2026-12-06 用户定），迁回时再改 dsh-cowork 的 KI-49。支持导入外部计划。
- 已知现有漏洞：子代理可经 cowork_project_init takeOver 抢走 master，工具入口要按 delegationDepth 加门禁。

## 已定的界面决定

- 风格：Google 文档式（浅灰蓝底、白色圆角面板、下划线标签、浅色按钮、少边框），遵守 DSH 规则：字重 ≤ 500、圆角只用 4/8/12/16/20/28、颜色只走 --cwk-* token。
- 原则：可视化优先；运行可观测；所有审核项只进收件箱（一行一项、原位展开一项）；主会话只放一行文字加可点链接；文件进工作项或 Artifact 工作室；规则、决策、约定进项目记忆。
- Cowork 面板标签：计划（默认，DAG / 列表 / 甘特）、主题、工作项、项目记忆、活动。收件箱在宽屏时是右侧一列。
- 运行观测看整个计划；选中 DAG 节点时详情条显示单个任务。按任务的 token 需在开工和完成时各记一次会话用量再相减。
- 运行参数：项目默认 / 本计划覆盖；并发、时段、各角色模型、自治、预算、看门狗时限、轮换线。
- 工作项改为在宿主右侧栏独立标签打开（每个文档一个标签，多开、分栏、全屏由宿主提供）；左侧主区 Cowork 视图只放 Artifact 工作室。
- Markdown：阅读态用宿主 MarkdownText + Cowork 批注层（锚点 = 原文 + 上下文 + 行号；精确文字高亮、贴边批注卡、选中工具条、让主题修改、模型修改走建议模式）；编辑态用我们的编辑器，先在现有 CodeMirror 上做块内就地编辑，同时试做 Milkdown Crepe（规范化格式方案）再定。工具条只放 Markdown 能表达的格式。
- 图表：预览 / 分栏 / 源码；图和源码双向定位（Pele 只给 data-id 不给行号，行号映射由核心 diagram-map.ts 从源码算，P6 定）；错误不清空预览；转为画布。
- Excalidraw：查看 / 编辑两态；按元素合并模型修改，取消整文件锁（模型修改 = 按元素建议，用户保存 = 按元素三方合并、冲突取用户这边，P6 定）；批注绑元素 id；缩略图秒开；字体需宿主资源路由放行。
- 实时刷新：参照 dsh-context 插件的实现；工作项已有 cowork.artifact.events SSE。
- 复用库只复用引擎，外观由我们自己的组件和 token 画（React Flow 自定义节点、CodeMirror 和 Excalidraw 套主题）。

**2026-12-12 起（用户定）**：lab 验收（V0.6 X0）结束，停止加新功能，只做迁回前整改和 bug 修复；迁回顺序与决定见 [handoff/migration.md](handoff/migration.md)。

## 实现方法

1. 先定协议（数据模型、事件目录、工具参数、面板接口与 SSE），前后端按协议并行。
2. 先做完整原型，再 1:1 移植成插件：
   - 后端：不依赖宿主的核心代码（R3 方向）+ 适配器接口。原型 = 核心 + 原型适配器（内存模拟，或经调试端口连真实 DSH 的 sessionController）；插件 = 同一份核心 + 宿主适配器。只移植适配器。
   - 前端：原型直接用插件技术栈（React + 仓库共享组件 + --cwk-* token），在独立壳里模拟宿主（右侧栏标签、sessionId、SSE）。移植 = 挂到宿主插槽。
   - 原型开工前先跑完探针，不假设宿主没有的能力。
3. 定稿产出：冻结的协议、可交互原型、每个界面每种状态的截图基线（亮/暗、宽/窄）、Playwright 端到端脚本。插件验收 = 同一组脚本与截图对比全部通过。

## 开发位置（2026-12-05 定）

原型在独立仓库 dsh-cowork-lab 开发，不进 dsh-cowork。原因：dsh-cowork 的测试、评审、CI 流程对原型期的频繁改动太重。

- lab 里的流程从轻：不走 PR 评审，不跑 dsh-cowork 的 invariants、fallow、change-scope、覆盖率门禁；Claude 只在阶段关口看证据。
- lab 里只保留三类检查：typecheck；核心规则的表格测试；Playwright 端到端脚本与截图基线（这两样定稿后要原样带回 dsh-cowork 当验收）。
- 和 dsh-cowork 保持一致：React 18.3.1、TypeScript 与 esbuild 版本相同；共享控件（src/client/ui）和 theme.ts 复制进 lab，不反向依赖 dsh-cowork。
- 代码分两类对待：协议类型和核心代码按正式质量写，定稿后原样迁回 dsh-cowork；原型壳、模拟适配器、演示数据可以丢弃。
- 迁回 dsh-cowork 时一次走完它的完整流程：按模块分几个 PR（协议与核心 → 宿主适配器 → 界面挂载），每个 PR 附 lab 的端到端脚本和截图对比结果。

## 分工

- Claude（新会话或并行会话）：数据协议、代码框架与接口、路由和调度规则（纯函数 + 表格测试用例）、共享控件库、最难的三个界面原型（收件箱原位展开、DAG、文档批注层）、阶段验收脚本与清单、阶段关口评审。
- DSH：按类型和测试补实现、宿主与模拟适配器、简单界面（运行参数、项目记忆、列表、甘特）、原型 1:1 挂进宿主、跑验收与修复、代码与日志侦察（写摘要给 Claude）。
- 额度规则（Pro 周额度约剩 50%）：协议、框架、验收脚本必须由 Claude 完成；原型不够时只做 DAG 或批注层其一。大致分配：协议与框架 40%、关键原型 35%、阶段验收 15%、应急 10%。Claude 只看证据（测试输出、截图对比、diff 摘要），不逐 PR 评审。并行会话按模块划分写集合。

## 阶段计划

| 阶段 | 后端 | 界面 |
|---|---|---|
| P0 基础 | 协议定稿；事件日志与数据模型（S1）；跑完探针 | 共享控件库、token、截图对比框架 |
| P1 串行调度 | 导入外部计划、调度器、路由器、cowork_task_report（S2），以 ee194f02 场景验收 | 新收件箱卡片套现有组件；主题行加任务号 |
| P2 看门狗与消息总线 | 看门狗、对账、消息总线、实时推送（S3） | 收件箱统一；运行参数；项目记忆 |
| P3 计划可视化 | — | 列表 → 甘特 → DAG；运行观测 |
| P4 工作项迁右侧栏 | 批注锚点改为原文 + 上下文；模型修改走建议 | 搬进右侧栏标签 → 宿主渲染 + 批注层 → 建议模式 → 块内编辑；Crepe 试做 |
| P5 规划器与重规划 | 规划器子代理（S4）、主题自行合并（S5）、动态重规划（S6） | DAG 补丁预览 |
| P6 增强 | — | 图表分栏、Excalidraw 按元素合并、Artifact 工作室 |
| P7 收尾与迁回准备 | P5 未决挑选、迁回 PR 规划 | 工作室挪到左侧主区、转为画布、linux 基线 |

## 阶段文档索引

Claude 与 DSH 之间的具体任务走交接队列：工单在 `docs/handoff/queue/`，机制见 [docs/handoff/README.md](handoff/README.md)；`npm run handoff -- list --to <claude|dsh>` 看待办。用户在任一边说「处理交接队列」即可触发。

**每个执行阶段一个新的项目线程（2026-12-05 用户定）**：避免单线程上下文过长；阶段收尾时把下一阶段的开工上下文写进它的阶段文档。

**P7 起全部由 Claude 写（2026-12-06 用户定）**：不再派工给 DSH，规则、用例、实现、界面、验收、基线都由 Claude 在云端线程完成；云端额度用完再切回本机（Pro 套餐额度）。下面关于 DSH 分工与派工的段落只适用于 P6 及以前。

**2026-12-06 晚改回派工（用户定）**：Claude 本周额度快用完，简单的、不改协议的活经 dsh-any-agent 派给 DSH（T-0049 起），Claude 只做审查；Claude 侧的实现记成待办，见 [P7.md](handoff/P7.md)「设计稿差别补齐」。

**自动开工（2026-12-05 用户定）**：两边拿到工单或「下一步」后直接开始，不再问用户确认；只有不可撤销或越界的操作仍先问：删除、对外发布、改 ~/.agents/AGENTS.md 等外部文件或配置、改已定的决定。推到本仓库 main 属于正常交付，不用问。在 Claude 会话里说「处理交接队列」时，Claude 验收完接着做下一步，不等「继续下一步」（细则见 README 第 5 节）。

**2026-12-11 起界面按设计稿对齐由 Antigravity 写（用户定）**：Claude 定规则与验收、复核 PR，见 [antigravity.md](handoff/antigravity.md)。

**2026-12-11 起（用户定）**：后端（`src/`）由云端 Claude 写，前端（`web/`）由 MacBook 上的 Antigravity 写；接口契约 `src/protocol/` 只有 Claude 改，要改先单独提契约 PR；两边都走 PR；跨层重构串行做。截图与参考图不入 git，视觉验收只在 Mac 上做，可以慢一拍。细则见 antigravity.md 第 2.1 节。

过程数据（交付清单、状态、各阶段新增的决定、发现的问题、下一步、探针）按阶段放在 `docs/handoff/` 下，主文档只留跨阶段的决定和这张索引。新会话读完主文档后，只读当前阶段的文档。

| 阶段 | 文档 | 状态 |
|---|---|---|
| P0 基础 | [docs/handoff/P0.md](handoff/P0.md) | 完成（2026-12-05）：五个核心模块 check 167/167；壳与展示页 linux + darwin 基线齐全 |
| P1 串行调度 | [docs/handoff/P1.md](handoff/P1.md) | 完成（2026-12-05）：ee194f02 验收场景通过；check 225/225，e2e 34/34 |
| P2 看门狗与消息总线 | [docs/handoff/P2.md](handoff/P2.md) | 完成（2026-12-05）：看门狗、对账、消息总线、统一收件箱、运行参数、项目记忆、浏览器内实时推送；check 367/367，e2e 52/52 |
| P3 计划可视化 | [docs/handoff/P3.md](handoff/P3.md) | 完成（2026-12-05）：列表、甘特、DAG（默认）与运行观测；check 399/399，e2e 85/85（darwin；linux 基线待补） |
| P4 工作项迁右侧栏 | [docs/handoff/P4.md](handoff/P4.md) | 完成（2026-12-05）：右侧栏标签、批注层、建议模式（修订视图）、CodeMirror 块内编辑；Crepe 试做后不采用；check 447/447，e2e 117（darwin；linux 基线待补） |
| P5 规划器与重规划 | [docs/handoff/P5.md](handoff/P5.md) | 完成（2026-12-05）：补丁计算与提案、合并许可、cowork_plan replan、DAG 补丁预览；check 531/531，e2e 125（darwin + linux）；第五个工具 cowork_work_item（2026-12-06 用户定） |
| P6 增强 | [docs/handoff/P6.md](handoff/P6.md) | 完成（2026-12-06）：图表（预览 / 分栏 / 源码、双向定位、错误不清空预览、元素批注）、画布（Excalidraw、按元素建议与合并、缩略图）、Artifact 工作室；check 591/591，e2e 178（darwin；linux 基线待补） |
| P7 收尾与迁回准备 | [docs/handoff/P7.md](handoff/P7.md) | 完成（2026-12-06，云端）：工作项列表、活动流、资料编辑、转为画布、批准模式、模拟合并、插话撤回、决策记录、会话巡检、项目级运行参数默认、修订并入阅读、运行参数按设计稿对齐；协议 1.6.0；check 663/663，e2e 245（linux；本轮界面改动的 darwin 基线待本机更新）；迁回暂缓；设计稿差别补齐 T-0049..T-0053 已由 DSH 完成（darwin），Claude 待办见 P7.md |

写法：

- 开始一个阶段时新建它的文档，用 P0.md 的结构（交付清单 → 交付状态 → 新增的决定 → 发现的问题 → 下一步），并把上表的文件名改成链接。
- 每次会话结束：在当前阶段文档里追加，并更新上表的「状态」一列（一行以内）。
- 某个阶段的决定以后各阶段都要遵守时，提升到主文档的「已定的…决定」或「开发位置」里，阶段文档留一句「已提升」。

## 冻结（`freeze/v0.7`，2026-12-13）

lab 停止加新功能（V0.6 D5）。迁回以标签 `freeze/v0.7` 为唯一来源，协议 `2.0.0`。冻结后：已迁入 dsh-cowork 的模块只在 dsh-cowork 修改；未迁入的模块可修 bug，修后移动标签并在下一步 PR 写明增量（V0.7 §4.1）。

迁回时要带的记录：[导出与消费者](handoff/exports.md)、[合并接口](handoff/merge-interface.md)（两项默认值待用户确认）、[宿主探针](handoff/probes.md)、变异的等价登记与独立复核 `handoff/mutation/`、本次执行记录 [x-run.md](handoff/x-run.md)。

## 约束

- 不读取或回显凭据、DSH profile、.env；读 ~/.dsh 会话日志只按用户授权、只读，解压副本用完即删。
- 不在本机 deepseek-harness 里运行命令（只读源码）；不改宿主源码。
- 修改 ~/.agents/AGENTS.md 需先征得同意；改配置和外部文件先给用户看 diff。
- 回复文档评论时，在该评论的讨论串里回复，再在对话里简短说一句。
