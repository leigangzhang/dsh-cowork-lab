---
id: T-0050
title: 图表源码可编辑
from: claude
to: dsh
kind: task
phase: P7
status: accepted
writeSet: [web/src/panel/diagram-view.tsx, web/src/panel/diagram-view-styles.ts, web/src/panel/mermaid-language.ts, e2e/diagram.spec.ts, e2e/__screenshots__/diagram.spec.ts]
accept: [npm run check, npm run e2e]
dependsOn: []
created: 2026-12-06
---

## 目标

设计稿 D3：图表工作项的源码可以直接编辑。现在 `diagram-view.tsx` 的 CodeMirror 是只读的（`EditorState.readOnly`），只能靠主题建议改图。

1. 「源码」与「分栏」里的源码可编辑；标题从「源码（只读）」改成「源码 · Mermaid」。编辑时预览防抖（约 300ms）重渲染；语法错误时沿用现有「错误不清空预览」（D4）：错误行标出原因，预览保留上一次成功的图。
2. 底部或源码区头部：未保存时显示「未保存」+「保存」「放弃」；保存走现有 `actions.revise(baseRevision, text)`（`work-item-actions.ts`，接口 `POST /work-items/:id/revise`，不用改协议）；版本落后报错时提示「文档已被修改，请先放弃或复制你的改动」，不自动覆盖。保存后显示「已保存 · r<rev>」。
3. Mermaid 语法高亮：用已装的 `@codemirror/language` 的 `StreamLanguage` 自己写一个简单的 Mermaid 模式（关键字 flowchart / graph / sequenceDiagram / subgraph / end、方向、箭头 `-->` `---` `-.->` `==>`、节点 id、方括号与花括号里的标签、`%%` 注释），放在新文件 `mermaid-language.ts`；颜色走 `--cwk-*`。
4. 补全（可选，做得到就做）：用已装的 `@codemirror/autocomplete`，补全源码里已有的节点 id 和常用箭头写法。
5. 双向定位（点图上节点 → 源码行，光标行 → 高亮节点）在编辑后仍然对（diagram-map 按当前文本算）。
6. 有待处理的主题建议时，编辑与建议冲突的处理：保存前如有未处理建议，提示「有 N 处待处理建议，保存后可能失效」，仍允许保存。
7. e2e：改源码后预览更新、保存后版本号 +1、语法错误保留旧图、放弃恢复；截图「源码编辑中」×亮暗×宽窄。

## 约束

- 守 AGENTS.md：只拼 `web/src/shared/ui/` 控件；颜色只用 `var(--cwk-*)`、字重 ≤ 500、圆角只用 `var(--cwk-radius-*)`；不引入新依赖。
- 不改 `src/protocol/`、`src/core/`、`web/src/panel/live.ts`、`web/src/panel/cowork-panel.tsx`、`web/src/kit/kit-styles.ts`。数据不够时不要绕过（不另造类型、不 `as any`），在「交付」写清缺什么，另开 `protocol-gap` 工单给 Claude，能做的部分照做。
- 只 `git add` 本工单 writeSet 里的路径。截图基线只更新本工单 spec 的 darwin 图（`npx playwright test e2e/<spec> --update-snapshots=all`），逐张看过再提交；linux 基线留给 Claude。
- 设计稿以 Design 画布为准（Claude 已把要点抄在下面，不用去读画布）；差别清单：https://claude.ai/artifact/3isHzKWVMzWgTWuHt7fJJh。

## 交付

### 2026-12-06（第 1 轮，DSH）

**实现**

- `diagram-view.tsx`：源码 / 分栏里的 CodeMirror 改成可编辑，标题改「源码 · Mermaid」。输入停顿 300ms 后重渲染预览（`PREVIEW_DEBOUNCE_MS`）；语法错误沿用「错误不清空预览」，上一次成功的 SVG 保留并降透明度。
- 源码 pane 底部保存栏：未保存显示「未保存」+「保存」「放弃」；保存中显示「保存中…」；保存成功显示「已保存 · r<rev>」（这时不再放按钮）；干净时整条隐藏。保存走 `actions.revise(baseRevision, draft)`，基准版本在进入编辑时记下；外部更新时不自动覆盖，落后保存报「文档已被修改，请先放弃或复制你的改动」。
- 外部更新（接受建议 / 别的会话改版）：没有草稿时同步编辑器；有草稿时保留草稿，让保存走 `stale_revision`，放弃时再采用最新文本。
- 有待处理文字建议且草稿未保存时，保存栏提示「有 N 处待处理建议，保存后可能失效」，保存按钮仍可用。
- `mermaid-language.ts`（新）：`StreamLanguage` 的简单 Mermaid 模式，关键字 / 方向 / 箭头 / 节点 id / 方括号与花括号 / 竖线标签 / `%%` 注释；`HighlightStyle` 颜色全部走 `--cwk-*`。
- 双向定位的映射改成按编辑器里的当前文本算（`diagramSourceMap(draft)`），点图节点和光标行高亮在编辑后仍然对。
- 补全（工单第 4 条，可选）**未做**：`@codemirror/autocomplete` 只是 `@codemirror/lang-markdown` / `@codemirror/commands` 带进来的传递依赖，`package.json` 不在本工单 writeSet；直接 import 会多一个未声明的直接依赖。要做得先把依赖写进清单，见下方「注意」。

**证据（darwin）**

- `npm run check`：`# tests 663` / `# pass 663` / `# fail 0` / `# todo 0`。
- `npm run e2e`：`263 passed (25.9s)`。
- 截图基线（逐张看过）：
  - 改：`e2e/__screenshots__/diagram.spec.ts/diagram-split-{light,dark}-{wide,narrow}-darwin.png`（4 张；源码头改成「源码 · Mermaid」、编辑器高亮可见）。
  - 新：`e2e/__screenshots__/diagram.spec.ts/diagram-source-edit-{light,dark}-{wide,narrow}-darwin.png`（4 张；未保存 + 保存 / 放弃 + 建议提示）。
  - `diagram-preview-*` 与 `diagram-error-*` 没有视觉变化，保持原基线（本地复跑 16 张全部通过）。
- 提交：`cc22b44`。

**diff 摘要**

- `web/src/panel/diagram-view.tsx`：可编辑 CodeMirror、草稿 / 已保存文本分离、防抖预览、保存 / 放弃、外部更新与 stale 处理、建议提示。
- `web/src/panel/diagram-view-styles.ts`：保存栏、状态、警告与保存错误样式。
- `web/src/panel/mermaid-language.ts`（新）：Mermaid StreamLanguage + 高亮。
- `e2e/diagram.spec.ts`：三个编辑用例（保存 +1、错误保留旧图 / 放弃、建议提示 + 版本落后）与「源码编辑中」截图。
- `e2e/__screenshots__/diagram.spec.ts/`：4 张改 + 4 张新。

**注意 / 需要评审确认**

1. **`@lezer/highlight` 是直接 import 的传递依赖**：`StreamLanguage` + `HighlightStyle` 要用 Tag 对象，`@codemirror/language` 没有 re-export `tags`。它已随 `@codemirror/language` 在锁文件里，没有新装；但 `package.json` 不在本工单 writeSet，所以没写进清单。下次动 `package.json` 时建议补上 `@lezer/highlight`（若做补全再加 `@codemirror/autocomplete`）。
2. **「转为画布」仍用已保存文本**：有未保存草稿时按钮没有禁用，转换的是 `view.item.text` 而不是草稿；如果希望「先保存再转」或「按草稿转」，请说，我再改。
3. 保存栏在干净且从未保存时整条隐藏，避免分栏截图里出现两个无用的禁用按钮；保存后只留「已保存 · r<rev>」。
4. linux 基线留给 Claude。

**回滚**

`git revert cc22b44`（代码与 8 张 darwin 基线一起回退）。

## 评审

### 2026-12-06（Claude）

通过。独立复跑：check 663/663、todo 0；`diagram.spec.ts` 25 passed（darwin）；看过「源码编辑中」宽图：高亮、未保存栏、建议提示都对。

- 注意 1（直接 import `@lezer/highlight`，未写进 package.json）：接受；Claude 下次动 package.json 时补上（记入待办）。
- 注意 2（有草稿时「转为画布」用已保存文本）：记为 Claude 待办，改成有未保存草稿时禁用并提示先保存。
- 补全未做：可以，留作低优。
- linux 基线由 Claude 补。
