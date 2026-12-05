---
id: T-0031
title: 工作项块内编辑（CodeMirror）
from: claude
to: dsh
kind: task
phase: P4
status: accepted
writeSet: [package.json, package-lock.json, web/src/panel/block-editor.tsx, web/src/panel/block-edit.ts, web/src/panel/block-editor-styles.ts, web/src/lab/, web/src/main.tsx, tests/core/block-edit.test.ts, e2e/block-editor.spec.ts, e2e/__screenshots__/block-editor.spec.ts/]
accept: [npm run check, npm run e2e]
dependsOn: [T-0030]
created: 2026-12-05
---

## 目标

工作项的编辑态：在阅读态里点一个块（带 `data-source-line-start/end` 的块级元素），该块原位换成 CodeMirror 编辑它的 Markdown 源码行，保存后整篇替换、版本 + 1。这一单只做**独立组件 + 纯函数 + 演示页**，接进 `work-item-tab.tsx` 由 Claude 做（Claude 同时在那里写批注层，避免两边同改一个文件）。

1. **纯函数 `web/src/panel/block-edit.ts`**（单测 `tests/core/block-edit.test.ts`）：
   - `blockSource(text, lineStart, lineEnd): string`：取第 lineStart..lineEnd 行（1 起、闭区间）的原文，不含最后一行的换行。
   - `replaceBlock(text, lineStart, lineEnd, source): string`：把这几行换成 source，其余字节不变（保留原文末尾换行与否）。
   - `applyFormat(source, selection { from, to }, format)` → `{ source, selection }`：format ∈ `bold | italic | code | link | heading | bullet | ordered | quote`，只做 Markdown 能表达的格式；行内格式包裹选区（已包裹则去掉），行级格式作用于选区覆盖的整行（再点一次去掉）。空选区时行内格式插入一对标记，光标放中间；link 插入 `[选区](url)` 并选中 `url`。
   - 越界（lineStart < 1、lineEnd < lineStart、超出总行数）抛 RangeError。用例自己写，覆盖每种格式的加 / 去、空选区、CRLF 不出现（原文只有 `\n`）。
2. **组件 `web/src/panel/block-editor.tsx`**：`BlockEditor({ text, revision, lineStart, lineEnd, onSave(nextText, baseRevision), onCancel })`。
   - CodeMirror 6，版本与 dsh-cowork 一致（精确版本，devDependencies）：`@codemirror/state 6.7.6`、`@codemirror/view 6.43.15`、`@codemirror/commands 6.11.1`、`@codemirror/language 6.13.1`、`@codemirror/lang-markdown 6.5.2`。只用这几个包，不引入 basic-setup 或主题包；外观用 `EditorView.theme` 接 `var(--cwk-*)`，字体与阅读态正文一致，自动增高（最少 3 行），不出外框阴影。
   - 编辑器上方一条格式工具条（共享 `Button` ghost / icon + `Tooltip`，图标用共享图标里已有的，没有就用文字），调 `applyFormat`。
   - 键盘：Mod-Enter 保存，Escape 取消，Mod-b / Mod-i 加粗 / 斜体。保存时内容没变就等同取消。
   - 下方「保存」「取消」两个按钮（共享 Button），保存调 `onSave(replaceBlock(...), revision)`。
3. **演示页**：`?view=block-editor` 渲染一个固定 Markdown 示例（宿主 `MarkdownText` 阅读态），点块进入编辑、保存后更新本地文本与版本号、显示 `r<revision>`；放在 `web/src/lab/`，`main.tsx` 只加路由分支。
4. **e2e `e2e/block-editor.spec.ts`**：点段落进入编辑 → 选中一段字点加粗 → Mod-Enter 保存 → 阅读态出现 `<strong>` 且版本 + 1；Escape 取消不改；只能同时编辑一个块。截图基线：编辑中的状态 亮 / 暗 × 宽 / 窄（darwin）。

## 约束

- 只拼共享控件，颜色只用 `var(--cwk-*)`，字重 ≤ 500，圆角只用 token；样式放 `block-editor-styles.ts` 导出常量（Claude 接入时并进 `styles.ts`），演示页自己挂上它。
- 不改 `src/`、`web/src/shared/`、`web/src/host/`、`work-item-tab.tsx`、`kit-styles.ts`、`styles.ts`。
- 共用检出：只 `git add` 本单 writeSet 里的路径和工单文件，不要 `git add -A`。

## 交付

### 2026-12-05 第 1 轮（dsh）

- 实现：
  - `web/src/panel/block-edit.ts`（新）：`blockSource`、`replaceBlock`、`applyFormat`。行号 1 起、闭区间；`replaceBlock` 保留其它行与全文末尾换行；行内格式支持包裹 / 去掉包裹（选区带标记或选区是内侧文字两种写法），空选区插入一对标记、光标居中；link 插入 `[选区](url)` 并选中 `url`；行级格式作用于选区覆盖的整行，再点一次去掉，切换格式时先清掉旧的块级标记；有序列表按非空行编号；越界抛 `RangeError`。
  - `web/src/panel/block-editor.tsx`（新）：CodeMirror 6 块内编辑器。自动增高（最少 3 行）、无外框阴影，主题全部接 `var(--cwk-*)`；工具条 8 个按钮（共享 `Button` ghost + `Tooltip`，没有共享图标就用文字）；Mod-Enter 保存、Escape 取消、Mod-b / Mod-i 加粗 / 斜体；保存用 `replaceBlock` 回调整篇文本与 `revision`，内容没变等同取消；有「未保存」标记。
  - `web/src/panel/block-editor-styles.ts`（新）：编辑器与演示页样式常量，颜色只用 token，字重 ≤ 500，圆角只用 token。
  - `web/src/lab/block-editor-demo.tsx`（新）：`?view=block-editor`，固定 24 行 Markdown 按空行切块，阅读态用宿主 `MarkdownText`，点块原位换成编辑器；保存后更新本地文本与 `r<revision>`；同一时刻只允许一个块编辑器。样式由演示页挂上。
  - `web/src/main.tsx`：只加 `view=block-editor` 路由分支。
  - `tests/core/block-edit.test.ts`（新）：9 条，覆盖取值 / 替换 / 四种行内 / 四种行级 / 切换 / 空行 / 越界 / 无 CR。
  - `e2e/block-editor.spec.ts`（新）：点段落进入编辑 → 全选加粗 → Mod-Enter 保存 → 出现 `<strong>` 且版本 + 1；Escape 取消不改；同一时刻只有一个编辑器；4 张截图基线。
- 验收（accept：`npm run check`，退出码 0；447 条含并行会话工作区里的 annotation-map 测试 8 条）：

```text
1..447
# tests 447
# suites 0
# pass 447
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

- 验收（accept：`npm run e2e`，退出码 0）：

```text
  97 passed (5.6s)
```

- 新增 darwin 基线（4 张，`e2e/__screenshots__/block-editor.spec.ts/`）：
  - `block-editor-{light,dark}-{wide,narrow}-darwin.png`
- 更新的既有基线：无（`npm run e2e` 对既有 60 张基线全绿）。
- 截图检查：看过亮宽、暗窄（另两张同构）；编辑中的工具条、3 行最小高度、取消 / 保存按钮、阅读态其余块正常，暗色 token 生效。
- 新依赖（精确版本，devDependencies，共 22 个新包 = 5 个直接 + 17 个传递）：
  - `@codemirror/state@6.7.6`
  - `@codemirror/view@6.43.15`
  - `@codemirror/commands@6.11.1`
  - `@codemirror/language@6.13.1`
  - `@codemirror/lang-markdown@6.5.2`
  - 传递依赖含 `@codemirror/autocomplete`、`lang-css`、`lang-html`、`lang-javascript`、`lint`、`@lezer/*` 等；不引入 basic-setup、主题包或 `@types/*`。
- diff 摘要：13 个文件，+1092。
  - 新增 `block-edit.ts`、`block-editor.tsx`、`block-editor-styles.ts`、`lab/block-editor-demo.tsx`、`tests/core/block-edit.test.ts`、`e2e/block-editor.spec.ts` 与 4 张基线。
  - 改 `web/src/main.tsx`（+3 行路由）、`package.json` / `package-lock.json`。
  - 未改 `src/`、`web/src/shared/`、`web/src/host/`、`work-item-tab.tsx`、`kit-styles.ts`、`styles.ts`；未碰并行会话的 annotation 文件。实现提交 `add01da`。
- 协议缺口 / 用例异议：无。接入说明：`BlockEditor` 保存只回调整篇新文本与 `baseRevision`，由调用方决定命令；样式在 `block-editor-styles.ts`，Claude 接入时并进 `styles.ts`。

## 评审

### 2026-12-05 Claude

通过。复跑 check（含新单测）全绿、e2e 111 passed（含 Claude 同时提交的批注层），看过亮宽基线。演示页按空行切块，接进工作项标签时 Claude 改用 markdown-it 顶层 token 的行范围切块（代码块里可以有空行）。
