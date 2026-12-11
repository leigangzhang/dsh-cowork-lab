# 设计稿与设计规则

## 文件

| 路径 | 内容 |
|---|---|
| `design/html/*.dc.html` | 原始设计稿 13 块画板。**不入库**（本仓库是公开的），只在各自电脑上；`design/html.sha256` 用来核对是不是同一版 |
| `design/ref/<id>.png` | 参考图，`npm run visual:ref` 从设计稿生成。像素对比以它为准。**不入库**，`npm run shots -- pull` 取回 |
| `design/ref/<id>.styles.json` | 同一区域用到的字号、字重、颜色、圆角 |
| `visual/targets.mjs` | 参考图与应用页面的对应关系、阈值 |

缺 `design/html/` 时从 [Design 画布](https://claude.ai/artifact/1dtUs2haFYnn1VpeumvUzE) 取，放进去后跑 `cd design/html && shasum -a 256 -c ../html.sha256`。生成本机参考图和量尺寸都要用它。

`WorkItems`（主区查看器）是旧方案，已由右侧栏标签取代，不做。

## 谁说了算

设计稿的外观（尺寸、间距、颜色、有没有边框）优先于 AGENTS.md 第 4 节的风格描述；第 4 节的硬约束（颜色走变量、字重 ≤ 500、不引入 UI 库、`web/src/shared/` 不改）仍然有效。

两处例外：
1. **字体**跟随宿主，不用设计稿里的 Roboto。参考图已经换成系统字体再截。
2. **说明文字**不做。设计稿里写给评审看的话（编号圆点，以及 `targets.mjs` 各项 `notes` 列的句子）已从参考图里去掉。

设计稿只有亮色、一种宽度。暗色和窄屏沿用现有做法，保证可读、不溢出，由 e2e 截图把关。

## 颜色

现有 `--cwk-*` 角色在 lab 里应取的亮色值（今天的值来自 `theme.ts` 的兜底，与设计稿不同）：

| 角色 | 设计值 | 用途 |
|---|---|---|
| `ink` | `#1f1f1f` | 正文、标题 |
| `muted` | `#444746` | 次要文字 |
| `soft` | `#5f6368` | 时间、表头、提示 |
| `border` | `#c4c7c5` | 按钮、分段控件、输入框边框 |
| `borderSoft` | `#e3e3e3` | 分隔线、进度条底 |
| `surface` | `#ffffff` | 面板、卡片 |
| `surfaceMuted` | `#f0f4f9` | 输入框底、灰色标签 |
| `page` | `#f0f4f9` | 页面底 |
| `accent` | `#175cd3` | 链接、主按钮、关键路径 |
| `accentSoft` | `#e8f0fe` | 选中行、蓝色标签底 |
| `success` / `successSoft` | `#0d652d` / `#e6f4ea` | |
| `warn` / `warnSoft` | `#b06000` / `#fef7e0` | |
| `danger` / `dangerSoft` | `#b3261e` / `#fce8e6` | |
| `model` / `modelSoft` | `#6941c6` / `#efedff` | 与 `accent` 共用宿主别名，亮色下会变蓝，所以用下面的补充变量 |

改法：`web/src/shared/theme.ts` 不动，在 `web/src/styles.ts` 的 `HOST_TOKENS_CSS`（宿主 token 模拟）里覆盖亮色值。

设计稿还用到、18 个角色里没有的颜色，定义成 `--cwl-*` 变量，集中放进新文件 `web/src/kit/design-tokens.ts`，亮暗各一套。除了它和上面的覆盖，别处不写裸色值：

| 变量 | 亮色 | 用途 |
|---|---|---|
| `--cwl-selected` / `--cwl-selected-ink` | `#d3e3fd` / `#0b3f9e` | 选中的筛选、分段、导航 |
| `--cwl-panel-tint` | `#f8fafd` | 分组行、泳道、次级面板底 |
| `--cwl-hairline` | `#f0f0f0` | 表格行线 |
| `--cwl-dot-ok` / `-warn` / `-danger` / `-idle` | `#1e8e3e` / `#f9ab00` / `#d93025` / `#9aa0a6` | 状态点、进度条 |
| `--cwl-bar-run` / `-done` / `-wait` / `-idle` / `-block` | `#a8c7fa` / `#81c995` / `#fdd663` / `#feefc3` / `#f6aea9` | 甘特条 |
| `--cwl-model` / `--cwl-model-soft` | `#6941c6` / `#efedff` | 决策记录、模型 |

## 字号、圆角、间距

- **字号**：12（默认小字）、13（正文）、11（标签、时间）、14–18（标题）、10 / 9（徽标）。设计稿没有 11.5、12.5 这类半号，现有代码里到处都是，换掉。
- **字重**：400 与 500，没有 600、700。行高 1.5。
- **圆角**：12 按钮与卡片内块、8 标签与筛选、16 面板与卡片、4 小元素，用 `--cwk-radius-*`。进度条、色条、圆点可以用 2、3、6px、50%。
- **间距**：2、4、6、8、10、12、14、16、20、24。按钮高 30，筛选 28，标签 22，图标按钮 28，输入框 32。
- **阴影**：卡片 `0 1px 2px rgba(60,64,67,.15)`；悬浮条 `0 1px 3px rgba(60,64,67,.25)`；菜单 `0 4px 16px rgba(60,64,67,.3)`；选中框 `0 0 0 2px` 加 accent。

以上是从设计稿统计出来的归纳。和某页的 HTML 有出入时，以那页的 HTML 为准。
