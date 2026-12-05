/**
 * 工作项投影与命令（P4）。规则以 tests/rules/work-item.test.ts（模块 work-item）为准。
 *
 * 一、projectWorkItems(base, events)：纯函数，不修改 base。严格模式同 plan-projection：对不上就抛 ProjectionError（带 seq）。
 *  - 每条事件 seq 必须大于当前 seq；非工作项事件只推进 seq。
 *  - workitem.created：插入（id 已存在抛错）。
 *  - workitem.revised：工作项必须存在，载荷 revision 必须等于当前 revision + 1；text、revision 取载荷，updatedAt = at。
 *    然后按插入顺序重定位该工作项的全部批注：r = relocateAnchor(新 text, 新 revision, thread.anchor)，
 *    thread.anchor = r.anchor，anchorStatus = r.status（已解决的也重定位）。
 *    再重定位该工作项 status 为 open 的建议：stale → status = 'stale'、resolvedAt = at（锚点不变）；否则 anchor = r.anchor。
 *  - annotation.added：工作项必须存在，threadId 不能已存在；插入。
 *  - annotation.replied：批注必须存在；comments 末尾追加。
 *  - annotation.resolved：批注必须存在；resolved 取载荷。
 *  - annotation.asked：批注必须存在；askedAt = at，askedSessionId 取载荷。
 *  - suggestion.proposed：工作项必须存在，suggestionId 不能已存在；插入。
 *  - suggestion.resolved：建议必须存在且 status 为 open；status 取载荷，resolvedAt = at。
 *
 * 二、workItemView(projection, workItemId) → WorkItemView | null：threads 按 anchor.startLine 升序、同行按 createdAt、
 *    再按插入顺序；suggestions 按 createdAt、再按插入顺序（全部状态）。工作项不存在为 null。
 *
 * 三、createWorkItemCommands(deps)：每个命令先读整个事件日志折叠成投影，校验，再一次 append（at = clock.now()，
 *    projectId = deps.projectId），写入后逐条 publisher.publish(projectId, { type: 'event', event })。
 *    被拒抛 WorkItemError(code)，不写事件。校验按下面列出的顺序，第一个不过的就抛。
 *  - addAnnotation({ workItemId, anchor, body, author })：unknown_item；body 去首尾空白后为空 → empty_body；
 *    anchor.revision ≠ 工作项 revision → stale_revision；relocateAnchor(text, revision, anchor) 为 stale → anchor_not_found。
 *    事件 annotation.added（actor = author），thread = { threadId: newThreadId(), workItemId, anchor: 重定位后的锚点,
 *    anchorStatus: 'exact', comments: [{ commentId: newCommentId(), author, body: 去首尾空白, createdAt: now }],
 *    resolved: false, askedAt: null, askedSessionId: null, createdAt: now }。返回 { threadId }。
 *  - reply({ threadId, body, author })：unknown_thread；empty_body。事件 annotation.replied（actor = author）。返回 { commentId }。
 *  - resolveThread({ threadId, resolved })：unknown_thread。事件 annotation.resolved（actor 'user'）。
 *  - askTopic({ threadId })：unknown_thread；sessionId = await deps.resolveSession(工作项)，null → no_session。
 *    先 sessions.prompt({ sessionId, mode: 'queue', text })，text =
 *    `【批注】<title> 第 <anchor.startLine> 行「<quote 换行换成空格后取前 40 个码点>」：<最后一条评论 body>\n请用建议模式修改：只提建议，不要直接改文件。`
 *    prompt 抛错原样抛出、不写事件；成功后事件 annotation.asked（actor 'user'）。返回 { sessionId }。
 *  - propose({ workItemId, anchor, replacement, author, threadId, rationale })：unknown_item；threadId 非 null 且不存在 →
 *    unknown_thread；stale_revision；anchor_not_found；replacement 等于重定位后的 quote → no_change。
 *    事件 suggestion.proposed（actor = author），suggestion = { suggestionId: newSuggestionId(), workItemId, threadId,
 *    anchor: 重定位后的锚点, replacement, author, rationale, status: 'open', createdAt: now, resolvedAt: null }。返回 { suggestionId }。
 *  - resolveSuggestion({ suggestionId, accept })：unknown_suggestion；status ≠ open → not_open。
 *    拒绝：事件 suggestion.resolved { status: 'rejected' }，返回 { revision: 当前 revision }。
 *    接受：a = applySuggestion(text, revision, suggestion)，不 ok → anchor_not_found；事件依次 suggestion.resolved
 *    { status: 'accepted' }、workitem.revised { revision + 1, text: a.text, source: 'suggestion' }（同一次 append，
 *    先 resolved 再 revised，这样被接受的建议不会在重定位里被标 stale）。返回 { revision: revision + 1 }。actor 都是 'user'。
 *  - revise({ workItemId, baseRevision, text, source })：unknown_item；baseRevision ≠ revision → stale_revision；
 *    text 与当前相同 → no_change。事件 workitem.revised（actor：source 为 topic 时 'topic'，否则 'user'）。返回 { revision }。
 */
import type {
  AnnotationThread,
  DomainEvent,
  ProjectId,
  RevisionSource,
  SessionId,
  Suggestion,
  TextAnchor,
  WorkItem,
  WorkItemAuthor,
  WorkItemId,
  WorkItemView,
} from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'

export interface WorkItemProjection {
  readonly seq: number
  readonly items: ReadonlyMap<WorkItemId, WorkItem>
  readonly threads: ReadonlyMap<string, AnnotationThread>
  readonly suggestions: ReadonlyMap<string, Suggestion>
}

export const EMPTY_WORK_ITEMS: WorkItemProjection = Object.freeze({
  seq: 0,
  items: new Map(),
  threads: new Map(),
  suggestions: new Map(),
})

export function projectWorkItems(base: WorkItemProjection, events: readonly DomainEvent[]): WorkItemProjection {
  void base
  void events
  throw new NotImplementedError('projectWorkItems')
}

export function workItemView(projection: WorkItemProjection, workItemId: WorkItemId): WorkItemView | null {
  void projection
  void workItemId
  throw new NotImplementedError('workItemView')
}

export const WORK_ITEM_ERROR_CODES = [
  'unknown_item',
  'unknown_thread',
  'unknown_suggestion',
  'empty_body',
  'stale_revision',
  'anchor_not_found',
  'no_change',
  'not_open',
  'no_session',
] as const
export type WorkItemErrorCode = (typeof WORK_ITEM_ERROR_CODES)[number]

export class WorkItemError extends Error {
  readonly code: WorkItemErrorCode
  constructor(code: WorkItemErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'WorkItemError'
    this.code = code
  }
}

export interface WorkItemCommandDeps {
  readonly projectId: ProjectId
  readonly ports: Pick<Ports, 'clock' | 'events' | 'sessions' | 'publisher'>
  readonly newThreadId: () => string
  readonly newCommentId: () => string
  readonly newSuggestionId: () => string
  /** 产出这个工作项的主题会话（宿主按 taskId 找当前 assignment）；找不到为 null。 */
  readonly resolveSession: (item: WorkItem) => Promise<SessionId | null>
}

export interface WorkItemCommands {
  addAnnotation(input: {
    readonly workItemId: WorkItemId
    readonly anchor: TextAnchor
    readonly body: string
    readonly author: WorkItemAuthor
  }): Promise<{ readonly threadId: string }>
  reply(input: { readonly threadId: string; readonly body: string; readonly author: WorkItemAuthor }): Promise<{ readonly commentId: string }>
  resolveThread(input: { readonly threadId: string; readonly resolved: boolean }): Promise<void>
  askTopic(input: { readonly threadId: string }): Promise<{ readonly sessionId: SessionId }>
  propose(input: {
    readonly workItemId: WorkItemId
    readonly anchor: TextAnchor
    readonly replacement: string
    readonly author: WorkItemAuthor
    readonly threadId: string | null
    readonly rationale: string
  }): Promise<{ readonly suggestionId: string }>
  resolveSuggestion(input: { readonly suggestionId: string; readonly accept: boolean }): Promise<{ readonly revision: number }>
  revise(input: {
    readonly workItemId: WorkItemId
    readonly baseRevision: number
    readonly text: string
    readonly source: RevisionSource
  }): Promise<{ readonly revision: number }>
}

export function createWorkItemCommands(deps: WorkItemCommandDeps): WorkItemCommands {
  void deps
  const todo = (): never => {
    throw new NotImplementedError('createWorkItemCommands')
  }
  return {
    addAnnotation: async () => todo(),
    reply: async () => todo(),
    resolveThread: async () => todo(),
    askTopic: async () => todo(),
    propose: async () => todo(),
    resolveSuggestion: async () => todo(),
    revise: async () => todo(),
  }
}
