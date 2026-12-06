---
id: T-0050
title: 图表源码可编辑
from: claude
to: dsh
kind: task
phase: P7
status: claimed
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

## 评审
