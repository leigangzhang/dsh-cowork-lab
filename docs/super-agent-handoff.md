# Super-Agent 交接文档

更新：2026-12-05。新会话（Claude 或 DSH）先读本文，再按需读下面的「真相来源」，不要重读整个仓库或重新推导已定的决定。会话结束前把新决定补回本文。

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
- 新增工具：cowork_plan（propose/import/policy/approve/pause/resume/cancel/status）、cowork_plan_submit、cowork_task_report、cowork_message。支持导入外部计划。
- 已知现有漏洞：子代理可经 cowork_project_init takeOver 抢走 master，工具入口要按 delegationDepth 加门禁。

## 已定的界面决定

- 风格：Google 文档式（浅灰蓝底、白色圆角面板、下划线标签、浅色按钮、少边框），遵守 DSH 规则：字重 ≤ 500、圆角只用 4/8/12/16/20/28、颜色只走 --cwk-* token。
- 原则：可视化优先；运行可观测；所有审核项只进收件箱（一行一项、原位展开一项）；主会话只放一行文字加可点链接；文件进工作项或 Artifact 工作室；规则、决策、约定进项目记忆。
- Cowork 面板标签：计划（默认，DAG / 列表 / 甘特）、主题、工作项、项目记忆、活动。收件箱在宽屏时是右侧一列。
- 运行观测看整个计划；选中 DAG 节点时详情条显示单个任务。按任务的 token 需在开工和完成时各记一次会话用量再相减。
- 运行参数：项目默认 / 本计划覆盖；并发、时段、各角色模型、自治、预算、看门狗时限、轮换线。
- 工作项改为在宿主右侧栏独立标签打开（每个文档一个标签，多开、分栏、全屏由宿主提供）；左侧主区 Cowork 视图只放 Artifact 工作室。
- Markdown：阅读态用宿主 MarkdownText + Cowork 批注层（锚点 = 原文 + 上下文 + 行号；精确文字高亮、贴边批注卡、选中工具条、让主题修改、模型修改走建议模式）；编辑态用我们的编辑器，先在现有 CodeMirror 上做块内就地编辑，同时试做 Milkdown Crepe（规范化格式方案）再定。工具条只放 Markdown 能表达的格式。
- 图表：预览 / 分栏 / 源码；图和源码双向定位（待确认 Pele 能输出映射）；错误不清空预览；转为画布。
- Excalidraw：查看 / 编辑两态；按元素合并模型修改，取消整文件锁；批注绑元素 id；缩略图秒开；字体需宿主资源路由放行。
- 实时刷新：参照 dsh-context 插件的实现；工作项已有 cowork.artifact.events SSE。
- 复用库只复用引擎，外观由我们自己的组件和 token 画（React Flow 自定义节点、CodeMirror 和 Excalidraw 套主题）。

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

### 第一个 lab 会话的交付（P0）

1. 仓库骨架：package.json（版本与 dsh-cowork 对齐）、tsconfig、esbuild 构建、`npm run check`（typecheck + 单测）、`npm run e2e`（Playwright）。
2. 给 DSH 看的规则文件 AGENTS.md：目录所有权、协议不可擅改、界面只拼共享控件、交付必附测试输出和截图。
3. 协议：`src/protocol/` 下的类型与事件目录（Plan / Feature / Task / Assignment / Message / Timer / Policy、四个新工具的参数、面板接口与 SSE 事件），附 docs/protocol.md。
4. 核心框架：`src/core/` 的模块与接口（plan-store、scheduler、router、watchdog、bus），宿主相关全部走 `src/ports/` 接口；`src/adapters/memory/` 内存适配器桩。
5. 规则测试：调度器和路由器各一组表格驱动用例（先红），作为 DSH 补实现的目标。
6. 前端壳：`web/` 下的独立壳与宿主模拟（右侧栏标签、sessionId、SSE 模拟），先放一个空的 Cowork 面板路由。

### P0 交付状态（2026-12-05）

六项都已完成，提交 49cf0e2，已推到 main。`npm run check`：94 条，21 过、0 失败、73 todo（调度器 41 + 路由器 30 + 2 条形状用例，先红）；`npm run e2e`：8 条全过。

- 协议 v0.1.0：`src/protocol/` 七个文件（model、task-state、patch、tools、events、panel、defaults）。
- 核心：`src/core/` 的 scheduler、router、watchdog、bus、plan-store 只有类型、签名和文件头里的规则，函数体抛 NotImplementedError；已实现的只有 paths（写集合比较）和 task-state（转换判定）。
- 端口：Clock、EventLog、SessionHost、Ticker、KvStore、PanelPublisher；`src/adapters/memory/` 全部有内存实现。
- 前端壳：`web/` 宿主模拟（右侧栏标签注册、sessionId、模拟 SSE 的 hello + 心跳）和空的 Cowork 面板（五个标签 + 空状态）；截图基线亮 / 暗 × 宽 1440 / 窄 1024。
- 规则用例已用一份草稿实现跑过一遍（73 条全过，草稿没有提交），用例之间没有矛盾。

### P0 新增的决定（2026-12-05）

- 测试直接跑 `.ts`：`node --test`，依赖 Node ≥ 22.19 的类型擦除；tsconfig 开 `erasableSyntaxOnly`、`verbatimModuleSyntax`，核心代码不能用 enum、参数属性、namespace。前端单独一个 `web/tsconfig.json`（DOM + JSX）。
- 「先红」不让 check 变红：`tests/rules/pending.ts` 列出未实现的模块，其用例以 node:test todo 运行。DSH 补完一个模块就从表里删掉它，从此是硬门禁；只能删不能加，期望值不能改。
- e2e 用 `@playwright/test` 1.65.1（与 dsh-cowork 的 playwright 版本一致）；本机浏览器版本不同时用 `PW_CHROMIUM_PATH`。截图基线按平台分开存（`-darwin` / `-linux`），用户 Mac 第一次跑 `npm run e2e:update` 生成 darwin 基线。
- 调度器排序 P0 用字典序（关键路径长度 → 计划优先级 → 等待时长 → taskId），加权打分推迟到 P5 并行阶段。检查顺序：plan_inactive → deps_unmet → gate_pending → blackout → feature_serial → path_locked → no_slot。
- 调度器槽位 = 未释放的 assignment 数（评审中、待合并也占槽位）；同一 Feature 有任务处于任何活跃状态（reserved 到 merge_ready）都串行等待；只读任务（inScope 为空）不占也不查路径锁。
- 关键路径把 Feature 依赖也算进去（下游 Feature 的任务算作依赖本任务）；只数未完成、未取消的下游。
- Feature 依赖满足 = 上游 Feature status=done，或它的未取消任务至少一个且全部 done；依赖任务 cancelled 不算满足（交规划器处理）。
- 禁开时段按 RunParams.utcOffsetMinutes 换算本地时间，左闭右开，可以跨午夜；时段内照常晋升 pending → ready，只是不预留。
- 路由器：Feature 已绑定主题时只等不换（busy → pending_review → path_conflict → no_session 轮换 → context_full 轮换 → 复用）；未绑定时用现有结构化匹配分数（≥ 4 且领先 ≥ 1），命中但忙、冲突、放不下都直接新建，不等待；歧义（领先不足 1）也新建，不进第三层模型。上下文用量未知按放得下处理。新建画像：标题截到 24 个码点，scope 暂用 Feature 标题。
- 状态机在文稿之外补三条转换：blocked / suspect → running（同一会话继续）；reported → done（只读或 reviewPolicy=none）；ready → pending（依赖被重新打开）。
- 工具门禁表 `TOOL_ACCESS`：子代理（delegationDepth ≥ 1）只能调 cowork_plan_submit；迁回时现有 cowork 工具入口按同一个 `ToolCaller` 加门禁。
- SSE 事件名 `cowork.plan.events`，载荷 hello / event / resync / heartbeat（15 秒）；断线先拉 `GET /snapshot` 再按 seq 续传。
- 共享控件复制自 dsh-cowork main 53aab4c，放 `web/src/shared/`，不改；宿主模拟在 body 上发布 `--dsw-alias-*`（亮暗两套），让 `--cwk-*` 走「宿主发布了别名」的路径。

### 发现的 dsh-cowork 问题

- `src/client/theme.ts` 的暗色兜底块：选择器是 `body[data-ds-dark-theme] .cw-root, .cwi-viewer, .cwi-list, .cwk-root`，只有第一个选择器带 body 前缀，所以宿主不发布别名时 `.cwi-viewer`、`.cwi-list`、`.cwk-root` 在亮色下也拿到暗色兜底（lab 里实测复现）。宿主发布别名时看不出来。修法：给每个选择器都加前缀。未改，留给 dsh-cowork。

### 下一步（P0 剩余）

- DSH：按 `tests/rules/` 补 scheduler、router 的实现，并从 `pending.ts` 删掉；补 plan-store 的 `projectEvents` 与 `validatePlanDraft`（用例由 Claude 先写）。
- Claude：plan-store 与 validatePlanDraft 的表格用例；截图对比框架之外的共享控件库与 token 页。
- 探针：见下文「待跑的探针」，未动。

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

## 待跑的探针

- S0 剩余：真实合盖休眠下 schedule 的补投；显式 interrupt_agent 的行为；子代理在 master 回合结束和宿主重启后能否继续接收 send_message。
- 右侧栏方案（提示词已在 2026-12-05 会话中给出，要点如下）：
  1. sidebarRightTabs.register 的 multiple 语义；按文档开多个实例、实例参数从哪读；openResource 能否让插件只接管工作项文件而普通 .md 仍走宿主预览；标题和小标记能否按实例设置。
  2. MarkdownText / MarkdownDelegateProvider 的 props；能否给块加属性或包容器、拿到源码位置；DOM 是否稳定、能否叠加 CSS Highlight。
  3. 分栏、全屏、拖宽时 tab body 是否重挂载、能否收到尺寸变化、草稿是否保留。
- 方法：只读宿主源码 + 隔离宿主（scripts/evidence/dsh-host-session.mjs）实测；同一探针失败两次就停。

## 约束

- 不读取或回显凭据、DSH profile、.env；读 ~/.dsh 会话日志只按用户授权、只读，解压副本用完即删。
- 不在本机 deepseek-harness 里运行命令（只读源码）；不改宿主源码。
- 修改 ~/.agents/AGENTS.md 需先征得同意；改配置和外部文件先给用户看 diff。
- 回复文档评论时，在该评论的讨论串里回复，再在对话里简短说一句。
