# Milkdown Crepe 试做与对比（T-0032）

- 日期：2026-12-05
- 环境：macOS（darwin）、Node v22.22.1、npm；试验目录 `/tmp/crepe-trial`（不在仓库内）
- 版本：`@milkdown/crepe` **7.23.1**（当前 latest）、`esbuild` 0.28.2、`react` / `react-dom` 18.3.1
- 范围：只做试做与对比。**没有改仓库 `package.json`、没有加依赖、没有改代码**；本目录只放本报告、截图与往返原文/导出。

试做页加载与 T-0031 演示页相同的 24 行 Markdown（`web/src/lab/block-editor-demo.tsx` 的 `DEMO_DOC`），并额外用一段含转义的文本做保真检查。页面与脚本在 `/tmp/crepe-trial`：`light.html`、`dark.html`、`escape.html`，esbuild 打包为 `dist/light.js`、`dist/light.css`、`dist/dark.js`、`dist/dark.css`。

## 1. 版本、体积与依赖

| 项 | 数值 |
|---|---|
| Crepe 版本 | 7.23.1（MIT） |
| lockfile 包数 | 243（4 个直接依赖之外 239 个传递包） |
| 直接依赖 | `@milkdown/crepe`、`react`、`react-dom`、`esbuild` |
| 安装后 `node_modules` | 86 MB |
| JS（min） | 2,793,564 B |
| JS（min + gzip） | 929,702 B（约 908 KB） |
| CSS（min） | 78,926 B |
| CSS（min + gzip） | 11,891 B |
| KaTeX 字体（woff / woff2 / ttf） | 1,076,572 B |
| dist 合计（JS + CSS + 字体，raw） | 约 3.95 MB |

关键传递依赖：`vue@3.5.47`（Crepe 的 UI 用 Vue 实现）、`katex`、`dompurify`、`codemirror@6`、`@codemirror/language-data`（全部语言）、`@codemirror/theme-one-dark`。`@milkdown/crepe` 的主入口静态 import 了所有 feature；即使关闭 `TopBar / AI / Latex / ImageBlock`，打包体积也几乎不变（默认 2,793,462 B vs 关闭后 2,793,564 B，差 102 B），说明 feature 开关不会 tree-shake。

### 与 T-0031 CodeMirror 方案对比

同一 esbuild 参数（bundle、minify、iife、es2022）构建 lab 的 `web/src/main.tsx`：

| 版本 | JS min | JS min + gzip |
|---|---|---|
| T-0030（不含块内编辑） | 665,681 B | 223,562 B |
| T-0031（含块内编辑与演示页） | 1,210,287 B | 409,176 B |
| **T-0031 增量** | **+544,606 B** | **+185,614 B** |

Crepe 的 JS 体积约为 CodeMirror 方案增量的 **5.1 倍**（gzip 约 5.0 倍），CSS 还没算在内；依赖树上 Crepe 是 239 个传递包，T-0031 只新增 22 个包（5 个直接 + 17 个传递）。

## 2. Markdown 往返保真

完整 diff 见同目录 `roundtrip.diff`、`edited.diff`、`escape.diff`，原文与导出见 `roundtrip-export.md`、`roundtrip-edited.md`。

### 2.1 加载后不做任何修改

```diff
-- 行内格式：粗体、斜体、行内代码、链接
+* 行内格式：粗体、斜体、行内代码、链接

-| 操作 | 快捷键 |
-| --- | --- |
+| 操作 | 快捷键       |
+| -- | --------- |
 | 保存 | Mod-Enter |
-| 取消 | Escape |
+| 取消 | Escape    |

-> 工具条只放 Markdown 能表达的格式。
-
+> 工具条只放 Markdown 能表达的格式。
```

- 列表标记 `-` 被改成 `*`。
- 表格对齐行 `---` 变成 `--`，单元格宽度被重新 pad；**内容没改，但源码文本变了**。
- 文末空行被删掉。
- 标题、引用、代码围栏、块间空行保留。

### 2.2 改三处（加粗一句、改一个列表项、改表格一格）

```diff
-这是一段可以点击的正文。点一个块进入编辑，按 Mod-Enter 保存，Escape 取消。
+**这是一段可以点击的正文**。点一个块进入编辑，按 Mod-Enter 保存，Escape 取消。

-* 行级格式：标题、无序 / 有序列表、引用
+* 行级格式：标题、列表、引用（改）

-| 保存 | Mod-Enter |
+| 保存 | Mod-Enter（保存） |
```

改动本身是准确的；表格因为前面的序列化规范，整表重新 pad（对齐行、单元格空白），但行内容没有丢。**结论：不是字节级往返。任何一次保存都会重写列表标记、表格对齐与文末空行，改到的是「无关的源码行」。**

### 2.3 转义

输入：

```md
这是 \*不是斜体\*，这是 \<tag\>，这是 \[不是链接\]，反斜杠 \\ 保留。
```

导出：

```md
这是 \*不是斜体\*，这是 \<tag>，这是 \[不是链接]，反斜杠 \ 保留。
```

`\<tag\>`、`\[不是链接\]` 的收尾反斜杠丢了，`\\` 变成 `\`。对以「原文 + 上下文」定位批注的模型，这会让 `quote/prefix/suffix` 失配。

## 3. 块内编辑与源码行号

- Crepe 是**整篇 ProseMirror 所见即所得**：一个 contenteditable 覆盖整份文档（代码块另有自己的 CodeMirror）；有 block handle 和 slash menu，但没有「阅读态只读、点某块把该块换成编辑器」的模式。
- **拿不到 Markdown 源码行号**：DOM 里 `[data-source-line-start]` 数量为 0；公开 API 只有 `getMarkdown()` 和 ProseMirror 位置，没有 mdast/source position 的映射。要与 `data-source-line-*` 或 `TextAnchor.startLine` 对齐，需要自己保留 source position（自定义 remark/milkdown 插件），且每次编辑后都要重算，成本高、易错。
- 因此「只编辑一个块、其余仍是宿主 MarkdownText 阅读态」用 Crepe 需要额外裁剪；它原生适合「整篇编辑」。

## 4. 主题定制

对 `@milkdown/crepe` 7.23.1 的 CSS 做静态统计（`lib/theme/common/*.css` 16 个文件，66,848 B）：

| 项 | 数量 |
|---|---|
| 规则 | 373 |
| `--crepe-*` 变量 | 28（frame 主题定义 23 个颜色/字体变量） |
| `border-radius` 声明 | 53（8 种值：2/3/4/8/12px、50%、999px、100px） |
| `font-weight` 声明 | 21（400 / 500 / **600 / 700**） |
| `box-shadow` 声明 | 15 |
| 硬编码颜色 | 9（只出现在 `diff.css`、`ai.css`；这两个 feature 可以关） |

- **颜色**：frame 主题的 23 个 `--crepe-color-*` 变量可以一对一映射到 `--cwk-*`，颜色基本可控；硬编码色只在 diff / AI 组件里。
- **圆角 / 字重 / 阴影 / 字体**：不能只靠变量。要满足「字重 ≤ 500、圆角只用 4/8/12/16/20/28」，需要覆盖上述 53 / 21 / 15 处，以及默认 16px 字号和 serif 标题字体。
- **代码块**：默认 `CodeMirror` feature 的 theme 是 `oneDark`，亮色页面里也是深色代码块（见 `crepe-light.png`）。要贴合亮色阅读态，必须传自定义 `CodeMirror` theme（`EditorView.theme`），或接受深色块。
- 截图 `crepe-light.png` 是 Crepe 默认主题：16px 正文、大号 serif 标题、带边框表格、明显阴影，与我们的 Google 文档式 token 差距较大。

## 5. 工具条限制

默认工具栏（关闭 Latex / AI / ImageBlock 后）有 5 项：粗体、斜体、**删除线**、行内代码、链接。删除线是 GFM 扩展，不是 CommonMark；要严格只留 Markdown 能表达的格式，需要 `Toolbar` 的 `buildToolbar(builder)` 清空后重建。内置 item 的 icon / `onRun` 命令没有作为独立 API 导出，重建要自己接 `@milkdown/kit` 的 command，工作量不小。Slash 菜单同理（`buildMenu` 可以重建，内置项不导出）。TopBar 默认关闭，AI 默认关闭。

## 6. 与 React 18.3.1 / esbuild 0.28.2 兼容性

- Crepe 不依赖 React，也没有 React peer dependency；试做页在 React 18.3.1 项目外单独挂载，页面加载与导出都正常，无 console error。但 Crepe 自带 Vue 3.5.47 runtime，和 React 18 同时存在，等于多一套视图运行时（也是包体积的主要来源之一）。
- esbuild 0.28.2 能打包；需要给 KaTeX 字体配置 `file` loader（`.woff` / `.woff2` / `.ttf`），CSS import 会被抽成独立 CSS。无 Node 内置模块依赖。未验证 SSR（本原型不需要）。

## 7. 结论与建议

**推荐继续用 CodeMirror 块内编辑（T-0031），不把 Crepe 作为 P4 的块内编辑方案。**

理由：

1. **与阅读态/锚点模型匹配**：CodeMirror 方案直接编辑 Markdown 源码，`blockSource` / `replaceBlock` 保留其余字节，源码行号与 `data-source-line-*`、`TextAnchor` 天然对齐。Crepe 是整篇 PM 文档，没有源码行号；加载即改写列表标记、表格对齐、转义与文末换行，批注锚点会失配。
2. **交互边界匹配**：P4 要的是「宿主 MarkdownText 阅读态 + 点一块换编辑器」，Crepe 是整篇 WYSIWYG；要模拟块内编辑需要额外裁剪，收益不抵成本。
3. **体积与依赖**：Crepe 是 CodeMirror 方案增量的 5 倍左右（约 0.93 MB gzip vs 0.19 MB），多 239 个传递包和一套 Vue runtime。
4. **外观控制**：颜色可变量化，但圆角/字重/阴影/字体/代码块主题需要大量覆盖，难以稳定收进我们的 token 约束。

Crepe 可以留作后续「编辑整篇」模式的候选（更接近 Notion/语雀的整篇所见即所得）。若要做，需要先接受并写明：

- 保存会规范化 Markdown（不是字节级保留），锚点需要在每次保存后重定位或选择「编辑期间禁用批注」。
- 自定义 source position 插件，才能把 PM 位置映射回源码行。
- 主题覆盖（53 处圆角、21 处字重、15 处阴影、16px/serif 字体、代码块 oneDark）。
- 工具栏重建（去掉 GFM 删除线、latex/AI），以及 ~0.93 MB gzip 的预算。

「两者并存」只在明确分成「块内源码编辑（CodeMirror）」与「整篇所见即所得（Crepe）」两种模式时才有意义；P4 不需要。

## 8. 证据与复现

截图（本目录）：

- `crepe/crepe-light.png`：默认主题、亮色、1440×900（整页 1440×941）。
- `crepe/crepe-dark.png`：`frame-dark.css`、暗色、1440×900。
- `crepe/crepe-narrow.png`：亮色、1024×720，检查窄屏换行。

原始导出与 diff：

- `crepe/roundtrip-export.md`：加载后未编辑的导出。
- `crepe/roundtrip-edited.md`：三处编辑后的导出。
- `crepe/roundtrip.diff`：原文 vs 未编辑导出。
- `crepe/edited.diff`：未编辑导出 vs 编辑后导出。
- `crepe/escape-source.md` / `crepe/escape-export.md` / `crepe/escape.diff`：转义往返。

复现命令（在 `/tmp/crepe-trial`）：

```bash
npm install
npx esbuild src/light.js src/dark.js --bundle --minify --outdir=dist --format=esm --target=es2022 \
  --loader:.woff2=file --loader:.woff=file --loader:.ttf=file
python3 -m http.server 4321
# 用 Playwright 打开 light.html / dark.html / escape.html，
# 等 body[data-ready] 后调用 window.__getMarkdown()、window.__applyEdits()
```

体积测量：

```bash
wc -c dist/light.js dist/light.css
gzip -c dist/light.js | wc -c
gzip -c dist/light.css | wc -c
find dist -type f \( -name '*.woff' -o -name '*.woff2' -o -name '*.ttf' \) -print0 | xargs -0 wc -c | tail -1
```

CodeMirror 对比测量使用 lab 的 `a1bcce6`（T-0030）与 `add01da`（T-0031）两个提交，以同一 esbuild 参数构建 `web/src/main.tsx` 后比较 `gzip` 大小；临时 worktree 已删除。
