/**
 * 只读文档（P8，协议 1.8.0，模块 documents）：计划全文、补丁差异、任务契约、交接，由投影与事件生成，不可编辑、不可批注。
 * 规则以 tests/rules/documents.test.ts 为准。下面的 Markdown 模板逐字照写（空行即一个 \n\n）；「- x」一行一项。
 *
 * 一、documentList({ projection, events }) → DocumentSummary[]（按 at 降序，同时刻按 docId 升序）：
 *  - plan:<planId>：每个计划。title `计划 v<rev> · <goal>`，planId，taskId null，at = plan.updatedAt。
 *  - patch:<proposalId>：每个补丁提案。title `补丁 v<patch.baseRev + 1>：<patch.reason>`，planId，taskId null，
 *    at = resolvedAt ?? createdAt。
 *  - contract:<taskId>：每个任务。title `契约 · <taskId> <title>`，planId，taskId，at = 最后一条 features / tasks 里含这个任务的
 *    plan.created 或 plan.patched 事件的 at（没有就用计划的 createdAt）。
 *  - handoff:<msgId>：每条带 handoff 的 message.posted。title `交接 · <taskId>`（message.taskId 为 null 时 `交接`），
 *    planId = 任务的（找不到为 null），taskId = message.taskId，at = 事件 at。
 *
 * 二、documentView(docId, { projection, events }) → DocumentView | null（docId 不存在为 null）；摘要字段同第一节。
 *  - plan：text =
 *      `# 计划 v<rev> · <goal>` + `\n\n状态：<status> · 批准：<autonomy>`
 *      + 每个 Feature（projection.features 里 planId 相同的，按 Map 顺序）：`\n\n## <feature.title>` + 它的任务（按
 *        projection.tasks 顺序）每个一行 `\n- <taskId> <title>（<status>）`，依赖非空时行尾再接 `，依赖 <dependsOn 用「、」连接>`
 *        （写在括号后面）；没有任务的 Feature 写 `\n（没有任务）`。
 *    diff null，refs []。
 *  - patch：text = `# 补丁 v<baseRev + 1>` + `\n\n<reason>` + `\n\n状态：<status>`。
 *    diff：先 cancelledTaskIds 每个 { op: 'remove', text: `<taskId> <title>` }（title 取投影里的任务，找不到只写 taskId），
 *    再 proposal.tasks 每个 { op: 'add', text: `<taskId> <title>` }。refs []。
 *  - contract：text = contractMarkdown(task)（第三节）。diff：找最后一条含这个任务的 plan.created / plan.patched 之前、
 *    最近一条含它的事件里那份任务快照 prev；没有 prev 或 contractMarkdown(prev) 与当前相同 → null；否则
 *    lineDiff(contractMarkdown(prev), contractMarkdown(task))。refs = task.contract.inputs。
 *  - handoff：text =
 *      `# 交接 · <taskId>` + `\n\n<summary>` + `\n\nHEAD：<head ?? '（无）'>`
 *      + `\n\n## 改动` + 每个 changedPaths `\n- <path>`（空写 `\n（无）`）
 *      + `\n\n## 命令` + 每条 `\n- <command> → <exitCode>`（空写 `\n（无）`）
 *      + `\n\n## 未决问题` + 每条 `\n- <q>`（空写 `\n（无）`）。
 *    diff null，refs = handoff.outputs。
 *
 * 三、contractMarkdown(task)：
 *   `# 契约 · <taskId> <title>` + `\n\n## 目标\n<objective>`
 *   + `\n\n## 验收` + 每条 `\n- <a>`（空写 `\n（未列出）`）
 *   + `\n\n## 写集合` + 每条 `\n- <path>`（空写 `\n（只读）`）
 *   + outOfScope 非空时 `\n\n## 不改` + 每条 `\n- <path>`
 *   + outputs 非空时 `\n\n## 产物` + 每条 `\n- <o>`
 *   + `\n\n估计：<size> · <tokens> token` + minutes 有值时 ` · <minutes> 分` + ` · 风险 <risk> · 评审 <reviewPolicy>`。
 *
 * 四、lineDiff(a, b)：按 \n 切行，求最长公共子序列；输出按顺序的 same / remove / add 行，同一处改动先 remove 后 add。
 *  有多个最长公共子序列时取任意一个（用例只用唯一解的输入）。
 */
import type { DiffLine, DocumentSummary, DocumentView, DomainEvent, Task } from '../protocol/index.ts'
import type { Projection } from './plan-projection.ts'

export interface DocumentsInput {
  readonly projection: Pick<Projection, 'plans' | 'features' | 'tasks' | 'proposals'>
  readonly events: readonly DomainEvent[]
}

export function documentList(_input: DocumentsInput): readonly DocumentSummary[] {
  throw new Error('documentList 尚未实现（tests/rules/documents.pending）')
}

export function documentView(_docId: string, _input: DocumentsInput): DocumentView | null {
  throw new Error('documentView 尚未实现（tests/rules/documents.pending）')
}

export function contractMarkdown(_task: Task): string {
  throw new Error('contractMarkdown 尚未实现（tests/rules/documents.pending）')
}

export function lineDiff(_a: string, _b: string): readonly DiffLine[] {
  throw new Error('lineDiff 尚未实现（tests/rules/documents.pending）')
}
