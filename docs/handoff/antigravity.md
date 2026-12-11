# Antigravity 交接：按设计稿改界面

目标：lab 的 14 个页面在亮色下与设计稿像素级一致（判定见第 4 节）。Antigravity 写代码，Claude 验收，用户合并。

开工前读：本文 → [design/README.md](../../design/README.md)（设计规则）→ [初始差异报告](../design/visual-baseline/report.md)。

## 1. 环境

Antigravity 和 Claude 不在同一台电脑上，靠 GitHub 交换代码。首次准备（需要 Node ≥ 22.19）：

1. 克隆 `https://github.com/leigangzhang/dsh-cowork-lab`，用 Antigravity 打开这个文件夹。
2. 把设计稿的 13 个 `*.dc.html` 复制到 `design/html/`（不入库，文件名不要改，`WorkItems.dc.html` 不用），核对版本：`cd design/html && shasum -a 256 -c ../html.sha256`。对不上就停下来告诉用户。
3. 安装依赖，生成本机参考图：

```bash
npm ci
npx playwright install chromium
npm run visual:ref -- --local
```

本机参考图让设计稿和应用用同一台电脑的字体渲染。最终以 Claude 那台 Mac 对入库参考图跑出的数字为准。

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
| `e2e/__screenshots__/*-darwin.png` | 只更新本页有意改动的 |
| `visual/targets.mjs` 的 `query`、`steps`、`wait` | 演示地址或 testid 变了才改 |

不能改：`src/`（协议与核心）、`tests/`、`web/src/shared/`、`design/`、`visual/` 的其余部分（阈值、裁切、脚本）、`-linux.png` 基线、`package.json` 依赖。

遇到下面的情况不要绕过，写进 PR 说明：
- **设计稿要的数据协议里没有**：写「缺什么、哪页要用」。不在界面里写死假数据，不用 `as any`。那块可以先空着。
- **应用有、设计稿没有的功能**（例如运行参数里的「看门狗 tick」）：不要删，写明它造成的差异，由用户定。
- **觉得参考图或阈值不对**：写明理由，由 Claude 改。

## 3. 流程

每页一个分支、一个 PR，从最新 `main` 拉，分支名 `antigravity/<id>`。前一个合并后再开下一个：各页共用样式文件，并行会互相冲突。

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

## 4. 验收标准

一个页面 PR 要同时满足：

1. `npm run visual:diff -- --only <id> --check` 通过，之前已通过的页面没有退步。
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

PR 说明写：差异数字（改前 → 改后）、compare 图、`check` 与 `e2e` 输出尾部、更新了哪些基线、第 2 节要写的缺口。

Claude 的复核：拉下 PR 分支，在 Claude 那台 Mac 上重跑上面的命令，看 compare 图、暗色与窄屏截图，再看 diff 有没有越界。不过就在 PR 里写明哪条没过。

## 5. 已知风险

这里对齐的是 lab。迁回插件后，颜色由 DSH 宿主的 `--dsw-alias-*` 决定，与设计稿不完全相同（例如宿主正文色是 `#0f1115`，设计稿是 `#1f1f1f`）。布局、尺寸、字号会保留；颜色要不要在插件里盖过宿主主题，迁回时由用户定。

## 6. 给 Antigravity 的第一句话

> 读 docs/handoff/antigravity.md，从第 0 步 foundation 开始。做完提 PR，停下来等我。
