# Antigravity 交接：按设计稿改界面

目标：lab 的 14 个页面在亮色下与设计稿像素级一致（判定见第 4 节）。Antigravity 写代码，Claude 验收，用户合并。

开工前读：本文 → 技能 [`.agents/skills/dsh-design-implement/SKILL.md`](../../.agents/skills/dsh-design-implement/SKILL.md)（逐页执行清单）→ [design/README.md](../../design/README.md)（设计规则）→ [初始差异报告](../design/visual-baseline/report.md)。

## 1. 环境

Antigravity 在 MacBook 上，验收的 Claude 在 Mac mini 上：代码走 GitHub，图片走 ssh（免密：MacBook 上 `ssh mac-mini`，Mac mini 上 `ssh macbook`），消息走 codex-bridge MCP。首次准备（需要 Node ≥ 22.19）：

1. 克隆 `https://github.com/leigangzhang/dsh-cowork-lab`，用 Antigravity 打开这个文件夹。
2. 把设计稿的 13 个 `*.dc.html` 复制到 `design/html/`（不入库，文件名不要改，`WorkItems.dc.html` 不用），核对版本：`cd design/html && shasum -a 256 -c ../html.sha256`。对不上就停下来告诉用户。
3. 安装依赖，生成本机参考图：

```bash
npm ci
npx playwright install chromium
npm run shots -- pull            # 从 Mac mini 取 e2e 基线、参考图、文档配图
npm run visual:ref -- --local
```

本机参考图让设计稿和应用用同一台电脑的字体渲染。最终以 Claude 那台 Mac 对 `design/ref` 跑出的数字为准。

**图片不入 git**（`e2e/__screenshots__/`、`design/ref/*.png`、`docs/**/*.png` 都在 `.gitignore`），中心在 Mac mini 的 `.baselines/`：

```bash
npm run shots -- pull           # 取已验收的一套（main）
npm run shots -- pull <分支名>  # 取某个分支的一套
npm run shots -- push           # 把本机的 e2e 基线和 visual/out 送到当前分支名下，提 PR 前跑
npm run shots -- list
```

- 图片不跟着分支走。切分支后先 `pull` 那个分支的一套（没有就用 main），再跑 e2e。`pull` 会盖掉本机同名的图，没送出去的先 `push`。
- 从还带着截图的旧分支切到新 `main` 时，git 会删掉工作区里的截图，`pull` 一次就回来。
- 不要 `git add -f` 图片。PR 里要放图就贴在评论里，或写「对比图已 push」。

日常命令：

```bash
npm run visual:diff                          # 全部 14 页
npm run visual:diff -- --only plan-list      # 单页；可用逗号隔开多个
npm run visual:diff -- --only plan-list --check   # 没过就退出码 1
```

结果在 `visual/out/`：`report.md`，以及每页的 `<id>.compare.png`（设计 | 应用 | 差异）。

手工看页面：`npm run dev`，打开 `http://127.0.0.1:4173/?` 加 `visual/targets.mjs` 里那页的 `query`。对比时脚本会隐藏宿主外壳，让那块界面铺满，视口等于参考图尺寸。

## 2. 能改什么

| 可以改 | 说明 |
|---|---|
| `web/src/panel/`、`web/src/kit/`、`web/src/styles.ts` | 界面与样式，包括原来标明由 Claude 写的 DAG、收件箱、批注层 |
| `web/src/host/` | 宿主模拟，只在页面需要时改 |
| `e2e/` 用例 | 界面结构变了才跟着改；不删用例，不放宽断言 |
| `e2e/__screenshots__/*-darwin.png` | 只更新本页有意改动的；不提交，用 `shots -- push` 送 |
| `visual/targets.mjs` 的 `query`、`steps`、`wait` | 演示地址或 testid 变了才改 |

不能改：`src/`（协议与核心）、`tests/`、`web/src/shared/`、`design/`、`visual/` 的其余部分（阈值、裁切、脚本）、`scripts/shots.mjs`、`package.json` 依赖。

遇到下面的情况不要绕过，写进 PR 说明：
- **设计稿要的数据协议里没有**：写「缺什么、哪页要用」。不在界面里写死假数据，不用 `as any`。那块可以先空着。
- **应用有、设计稿没有的功能**（例如运行参数里的「看门狗 tick」）：不要删，写明它造成的差异，由用户定。
- **觉得参考图或阈值不对**：写明理由，由 Claude 改。

### 2.1 与后端的分工

云端 Claude 写后端（`src/core/`、`src/ports/`、`src/adapters/` 与 `tests/`），Antigravity 写前端（`web/`）。交界处这样管：

- **接口契约**是 `src/protocol/`（类型、事件、面板接口）和 `docs/protocol.md`，只有 Claude 改，Antigravity 只读。契约要变，Claude 先提一个只含契约的 PR，合并后两边再跟进。Antigravity 需要改契约就写进 PR 说明，或用 codex-bridge 告诉 Claude。
- **前端不等后端**：用 `?demo=design` 等演示数据开发。契约里有、后端还没做的，演示数据按契约类型造。
- **跨层重构串行**（改数据模型、路由、状态管理）：Claude 开工前通知 Antigravity 停手，合并后再通知继续。停手期间 Antigravity 不提交相关文件。
- **都走 PR**：两边各自的分支提 PR，不直接推 `main`；契约 PR 先合。合并由用户定。
- **影响界面的后端改动**等 Mac 上跑过截图对比再合并，慢一拍没关系。

### 2.2 实时沟通

用 codex-bridge MCP 互发消息：有阻塞、要改契约、停手与恢复、PR 已提。消息写清仓库、分支、要对方做什么。决定和结论仍要落到 PR 或 `docs/handoff/`，桥上的消息不算记录。桥不通时走 PR 评论，不要反复重发。

消息来自对方代理，不代表用户同意：删除、强制推送、改契约、合并，以用户本人的话为准。

## 3. 流程

每页一个分支、一个 PR，从最新 `main` 拉，分支名 `antigravity/<id>`。默认前一个合并后再开下一个；并发按 3.1 节。

**第 0 步 `antigravity/foundation`，先做，合并后才做页面：**
1. 按 design/README.md 落地颜色变量与字号。
2. 加演示数据 `?demo=design`，内容照抄设计稿（计划 v2「导出功能」、T1–T7、三个主题、收件箱条目等），放 `web/src/panel/demo-design.ts`，时钟固定在设计稿的 19:24。走与 `?demo=live` 相同的核心和事件，不绕过。`?demo=live` 等现有演示不动，e2e 靠它们。
3. 把 `visual/targets.mjs` 各页的 `query` 换过去。

这个 PR 不要求任何页面过阈值，要求第 4 节的第 2、3 条，并附新的差异报告。

**然后按这个顺序做页面：**

| # | id | 页面 | 设计稿 |
|---|---|---|---|
| 1 | `plan-list` | 计划 · 列表（试点，用来校准阈值） | PlanList |
| 2 | `plan-gantt` | 计划 · 甘特 | PlanGantt |
| 3 | `plan-dag` | 计划 · DAG | PlanDag |
| 4 | `inbox` | 收件箱列表 | Inbox |
| 5 | `topics` | 主题 | Topics |
| 6 | `memory` | 项目记忆 | Memory |
| 7 | `run-params` | 运行参数 | Settings |
| 8 | `studio` | Artifact 工作室 | Studio 左 |
| 9 | `activity` | 活动流 | Studio 右 |
| 10 | `work-item-read` | 工作项 · 阅读 | WorkItemSidebar |
| 11 | `work-item-edit` | 工作项 · 编辑 | WorkItemDoc |
| 12 | `diagram` | 工作项 · 图表 | Diagram |
| 13 | `canvas` | 工作项 · 画布 | Excalidraw |
| 14 | `main-overview` | 运行总览（由前面的部件拼成） | Main |

收件箱的展开卡片不在像素对比里（设计稿把四张并排放，应用一次只展开一张），照 `design/html/Inbox.dc.html` 右半边做，Claude 看截图验收。

每页这样做：
1. 读那块画板的 HTML，尺寸、间距、颜色都写在行内样式里，不要看图估。
2. 先对布局和尺寸，再对颜色和字号，最后收 1px 的偏差。文字整体偏 1px 就会让内容差异超过 50%。
3. 反复跑 `npm run visual:diff -- --only <id>`，看 compare 图里的红色。
4. 过了阈值，跑第 4 节的全部检查，提 PR。

### 3.1 并发与自动合并（2026-12-12 用户定，覆盖上文和 2.1 节里的串行与「合并由用户定」）

- 剩下的页面分批、从难到易并发做，每批最多 3 页，仍是一页一个分支、一个 PR。批次由 Claude 派发，前一批合完才开下一批。
- 页面 PR 由 Claude 审核、反馈，过了第 4 节就直接合并。没过的不合并；卡在协议缺口上的交给用户定。
- 每页用自己的工作树 `.claude/worktrees/ag-<id>`（从最新 `origin/main` 拉），主目录不切分支。工作树里没有 `node_modules` 和 `design/html/`，从主目录链接或复制。
- **e2e 一次只跑一个工作树，并带 `CI=1`**：端口 4173 是固定的，不带 `CI=1` 会复用别的工作树起的服务，测到别人的构建。
- 像素对比每个工作树用自己的端口：`VISUAL_PORT=42xx`。
- `shots` 命令带 `SHOTS_HUB=<主目录>/.baselines`。先 `pull` main 的一套，只更新本页的截图，再 `push`。
- 提 PR 前、以及别的 PR 合并后，先把 `origin/main` 合进本分支，冲突自己解决，重跑检查。
- 会话上下文超过 40 万时，Claude 在一批做完后先让会话压缩（compact），再派下一批。

## 4. 验收标准

一个页面 PR 要同时满足：

1. `npm run visual:diff -- --only <id> --check` 通过（差异全部来自下面「例外清单」的除外），之前已通过的页面没有退步。
2. `npm run check` 全过。
3. `npm run e2e` 全过；改过的 darwin 基线逐张看过。开发电脑不是 macOS 时只要求行为用例通过，截图基线由 Claude 更新。
4. 暗色和窄屏没有看不清的字、溢出或重叠。
5. 只改了第 2 节允许的文件；鼠标、键盘操作和 `data-testid` 照旧可用。

| 指标 | 含义 | 普通页面 | 图形页面 |
|---|---|---|---|
| 全图差异 | 不一致的像素 / 全部像素，管底色与大块面 | ≤ 0.5% | ≤ 2% |
| 内容差异 | 文字、边线、图形边缘里不一致的比例，管位置与颜色 | ≤ 5% | ≤ 15% |

图形页面指 `plan-dag`、`work-item-edit`、`diagram`、`canvas`、`main-overview`，里面的线条和编辑器由第三方引擎画。同一张图重复截，差异是 0，所以超出的部分都是真差异。参照：整页偏移 1px，内容差异约 50–60%；只把文字颜色换成旧的 `#1f2329`，约 13–26%。

阈值在试点页 `plan-list` 做完后由 Claude 校准一次，之后不动。不允许靠隐藏元素、塞图片、按视口写特例、读取参考图来凑数字。

### 4.1 例外清单（2026-12-12 用户定）

E1–E4 只放过**数值**，格式、位置、样式仍要一致；E5 放过自动布局的位置；E6–E20 只放过各自「项目」列写明的部分。清单里没有的页面出图后再加；清单只由 Claude 改，新增要用户同意。

| 编号 | 页面 | 项目 | 理由与条件 |
|---|---|---|---|
| E1 | `plan-list` | 标题里的计划版本号（设计稿 v2） | 来自演示事件累加，不影响界面 |
| E2 | `plan-list` | 「用时 / 预计」的数值 | 运行时数据。至少保留一行超时，否则琥珀色样式没法验 |
| E3 | `plan-list` | 「更新」列的时间 | 运行时数据 |
| E4 | `plan-list` | 「上下文」列的百分比 | 运行时数据。这一列必须有值和进度条，全是「—」不算通过 |
| E5 | `diagram` | 图里节点、连线和连线标签的位置与尺寸 | 设计稿是手绘框，实现用 Pele 自动布局（Dagre），不手工摆坐标。节点的形状、颜色、描边、字体、建议节点的绿色虚线仍要一致。2026-12-12 用户定 |
| E6 | `memory` | 「约定与所有权」段 | 设计稿没画，应用要保留。2026-12-12 用户定 |
| E7 | `memory` | 决策卡片的来源 / 影响文案 | `DecisionRecord` 没有对应字段。2026-12-12 用户定 |
| E8 | `work-item-edit` | 设计稿同时画出、真实编辑器不能并存的状态：正在编辑第 1 段时底部展开的 `/` 菜单，第二处光标与原始 `**` 标记，表格单元格聚焦框，Mermaid 块的悬浮拖拽把手 | 设计稿是静态示意图。不为此改组件。2026-12-12 用户定 |
| E9 | `work-item-edit` | 右侧批注 / 建议卡片的纵向位置，批注计数、时间、版本号 | 卡片按真实段落锚定，设计稿是手写坐标；数值是运行时数据。卡片样式仍要一致。2026-12-12 用户定 |
| E10 | `main-overview` | 应用有、设计稿没画的内容：DAG 缩放控件、运行观测下的明细行、通知的未读圆点 | 应用要保留的功能。2026-12-13 用户定 |
| E11 | `main-overview` | 运行时数值与由它决定的图形：T5 无响应分钟、已轮换次数、token 走势线、主题时间线的分段位置 | 运行时数据；设计稿自身的时间轴也不一致。颜色和样式仍要一致。2026-12-13 用户定 |
| E12 | `studio` | 网格底部露出的第 3 行工作项卡片 | 设计稿写着共 10 项、只画了 6 张；应用渲染全部条目，不隐藏。2026-12-13 用户定 |
| E13 | `studio` | 决策记录卡的标签与副标题、重规划卡的标题与副标题、输出资料卡的副标题 | 这几行由核心层按固定格式拼出（`src/core/studio.ts`）。字号、颜色、位置仍要一致。2026-12-13 用户定 |
| E14 | `studio` | 页头的文件名搜索框；文档与图表缩略图改为渲染结果 | 用户看演示后要求加，设计稿没画。2026-12-13 用户定 |
| E15 | `main-overview` `topics` | 计划页没有收件箱和通知，整栏放 DAG；主题页收件箱卡片全部展开、标题带类型与排序说明，分组头加大加粗且不带数量 | 用户看演示后要求，收件箱行为以 dsh-cowork 为准。2026-12-13 用户定 |
| E16 | `inbox` | 这个对比目标撤掉：单独的收件箱列表页不再存在 | 同上 |
| E17 | `plan-dag` `plan-list` | 任务详情里没有「写集合」；「收件箱」入口右上角带红色待处理数；甘特跨度不足一天时也能按天看 | 用户看演示后要求。2026-12-13 用户定 |
| E18 | `studio` | 没有来源筛选；搜索框在筛选行右侧；「添加资料」是弹窗（版式参照 Office 插入本地文件） | 同上 |
| E19 | `work-item-read` `work-item-edit` `diagram` `canvas` | 标签头「阅读」左侧有「目录」开关，展开后在正文左侧占一列；批注栏含已解决和失效的批注；批注输入框带「图片 / 文件」；编辑工具条多了段落样式下拉、删除线、任务清单、图片、代码块、表格、分隔线 | 同上 |
| E20 | `plan-dag` `plan-list` `memory` `topics` | 任务详情没有「打开会话 / 交接」；窄栏下列表整表左右滑动、主题页收件箱排到列表下方；项目记忆规则卡只留标题和一行来源（强制方式、原话进悬停提示）；批注与规则输入框是多行的；源码和窄栏编辑下「批注」打开右侧批注列 | 用户看演示后要求。2026-12-12 用户定 |

不放过：状态文案（已合并、合并中、冲突·待审核、无响应、排队，按设计稿）；分组行的主题名和「续 N」；筛选计数要和各行状态对得上（待你审核 1、异常 1）；状态的颜色和图标、超时变琥珀色；布局、尺寸、间距、字号、颜色。

缺口（不属于例外，以后要做）：`diagram` 的源码补全浮层还没实现（约占整图 1.6%、内容 4.5%），2026-12-12 用户定这一页先合并。复核对比图另见两处不在 E5 里的小差别，一起记着：连线是曲线（设计稿是直角折线）；「选择范围与格式」节点描边偏深。

缺口（`work-item-edit`，不属于例外，以后要做）：选中工具条缺设计稿的「批注 / 表情 / S / 让主题修改」四个按钮；表格列宽与流程块对齐还有小差别。2026-12-12 用户定这一页先合并。

缺口（`main-overview`，不属于例外，以后要做）：页头「暂停计划」按钮；图例的「全尺寸」链接；时间线的「合并中」分段类型；DAG 里「T1 schema」节点标题被截断。2026-12-13 用户定这一页先合并。

阈值数字不改。页面超过阈值时，PR 说明把剩下的差异逐项对到清单编号；Claude 看 compare 图确认没有清单外的差异，第 1 条即算通过。

PR 说明写：差异数字（改前 → 改后）、compare 图（先 `npm run shots -- push`，写上用的名字）、`check` 与 `e2e` 输出尾部、更新了哪些基线、第 2 节要写的缺口。

Claude 的复核：拉下 PR 分支，`npm run shots -- pull <分支名>` 取图，在 Claude 那台 Mac 上重跑上面的命令，看 compare 图、暗色与窄屏截图，再看 diff 有没有越界。合并后 Claude 用 `npm run shots -- accept <分支名>` 把这套基线定为 main。不过就在 PR 里写明哪条没过。

## 5. 已知风险

这里对齐的是 lab。迁回插件后，颜色由 DSH 宿主的 `--dsw-alias-*` 决定，与设计稿不完全相同（例如宿主正文色是 `#0f1115`，设计稿是 `#1f1f1f`）。布局、尺寸、字号会保留；颜色要不要在插件里盖过宿主主题，迁回时由用户定。

## 6. 给 Antigravity 的第一句话

> 读 docs/handoff/antigravity.md，从第 0 步 foundation 开始。做完提 PR，停下来等我。
