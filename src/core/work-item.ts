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
 *    `【批注】<title> 第 <anchor.startLine> 行「<quote 换行换成空格后取前 40 个码点>」：<最后一条评论 body>\n请用 cowork_work_item 的 suggest 提交建议：只提建议，不要直接改文件。`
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
 *
 * 四、P6：图表（diagram）与画布（canvas）。规则以 tests/rules/work-item-canvas.test.ts（模块 work-item-canvas）为准；
 *    上面一到三条对 markdown 不变，对 diagram 也不变（diagram 的文字就是 Mermaid 源码），除非下面另说。
 *  投影：
 *  - WorkItemProjection 多一个 elementSuggestions（按元素建议，key = suggestionId）。
 *  - suggestion.elements_proposed：工作项必须存在，suggestionId 在 suggestions 和 elementSuggestions 里都不能已存在；插入。
 *  - suggestion.resolved：先在 suggestions 里找，没有再到 elementSuggestions 里找；都没有抛错；规则同上（必须 open）。
 *  - workitem.revised 的重定位按工作项种类：
 *    · markdown / diagram：anchor 非 null 的批注照旧重定位；重定位不是 stale 且 element 非 null 时，
 *      element = { ...element, revision: 新 revision }；stale 时 element 不变。anchor 为 null 的批注不动。
 *      文字建议照旧。
 *    · canvas：scene = parseCanvasScene(新 text)。每条批注（element 非 null）：scene 非 null 且有这个元素 →
 *      anchorStatus 'exact'，element = { elementId, label: canvasElementLabel(元素), revision: 新 revision }；
 *      否则 anchorStatus 'stale'，element 不变。status 为 open 的按元素建议：scene 为 null 或
 *      checkElementChanges(scene, changes) 不 ok → status 'stale'、resolvedAt = at；否则不变。
 *  - workItemView：threads 排序键 anchor 为 null 时按 0；elementSuggestions 按 createdAt、再按插入顺序（全部状态）。
 *  命令（新增错误码 wrong_kind、invalid_scene、invalid_element、duplicate_element、stale_element）：
 *  - addAnnotation、propose：在 unknown_item（propose 还有 unknown_thread）之后，工作项是 canvas → wrong_kind。
 *    addAnnotation 写的批注 element 为 null。
 *  - revise：在 unknown_item 之后，canvas → wrong_kind（画布走 reviseCanvas）。
 *  - addElementAnnotation({ workItemId, element, body, author })：unknown_item；markdown → wrong_kind；empty_body；
 *    element.revision ≠ revision → stale_revision。然后：
 *    · diagram：map = diagramSourceMap(text)；r = elementDefinitionRange(text, map, elementId)，null → anchor_not_found；
 *      anchor = anchorFromRange(text, r.start, r.end, revision)；element = { elementId, label: 该元素的 label, revision }。
 *    · canvas：scene = parseCanvasScene(text)，null → invalid_scene；没有这个元素 → anchor_not_found；
 *      anchor = null；element = { elementId, label: canvasElementLabel(元素), revision }。
 *    事件 annotation.added（actor = author），批注其余字段同 addAnnotation（anchorStatus 'exact'）。返回 { threadId }。
 *    入参 element.label 不用，以源码 / 场景为准。
 *  - askTopic：批注 anchor 为 null（画布）时 text =
 *    `【批注】<title> 元素 <elementId>「<label 换行换成空格后取前 40 个码点>」：<最后一条评论 body>
请用 cowork_work_item 的 suggest_elements 按元素提交建议：只提建议，不要直接改文件。`
 *    其余照旧（图表上点出的批注有文字锚点，用原来的格式）。
 *  - proposeElements({ workItemId, changes, author, threadId, rationale })：unknown_item；threadId 非 null 且不存在 → unknown_thread；
 *    不是 canvas → wrong_kind；changes 为空 → no_change；scene 为 null → invalid_scene；
 *    checkElementChanges 不 ok → 它的 error。事件 suggestion.elements_proposed（actor = author），suggestion =
 *    { suggestionId: newSuggestionId(), workItemId, threadId, changes, author, rationale, status: 'open', createdAt: now, resolvedAt: null }。
 *    返回 { suggestionId }。
 *  - resolveSuggestion：suggestionId 在 suggestions 里 → 照旧；在 elementSuggestions 里 → status ≠ open → not_open；
 *    拒绝同上；接受：scene 为 null → invalid_scene；a = applyElementChanges(scene, changes)，不 ok → a.error；
 *    同一次 append 先 suggestion.resolved { accepted } 再 workitem.revised { revision + 1, text: serializeCanvasScene(a.scene),
 *    source: 'suggestion' }。都不在 → unknown_suggestion。
 *  - reviseCanvas({ workItemId, baseRevision, text }) → { revision, mergedFrom, conflicts }（画布保存，source 'user'，actor 'user'）：
 *    unknown_item；不是 canvas → wrong_kind；baseRevision < 1 或 > 当前 revision → stale_revision；
 *    ours = parseCanvasScene(text)，null → invalid_scene。
 *    · baseRevision = 当前：next = serializeCanvasScene(ours)；next 等于当前 text → no_change；
 *      事件 workitem.revised { revision + 1, text: next }；返回 { revision: revision + 1, mergedFrom: null, conflicts: [] }。
 *    · baseRevision < 当前：基准文本 = 事件日志里这个工作项在 baseRevision 时的 text（workitem.created 的 item.text，
 *      或 revision 等于它的 workitem.revised 的 text）；base、theirs（当前 text）解析为 null → invalid_scene；
 *      m = mergeCanvasScenes(base, ours, theirs)；next = serializeCanvasScene(m.scene)；next 等于当前 text → no_change；
 *      事件 workitem.revised { revision + 1, text: next }；返回 { revision: revision + 1, mergedFrom: baseRevision, conflicts: m.conflicts }。
 */
import type {
  AnnotationComment,
  AnnotationThread,
  DomainEvent,
  ElementAnchor,
  ElementChange,
  ElementSuggestion,
  NewDomainEvent,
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
import { NotImplementedError, ProjectionError } from './errors.ts'
import { applySuggestion, relocateAnchor } from './text-anchor.ts'

export interface WorkItemProjection {
  readonly seq: number
  readonly items: ReadonlyMap<WorkItemId, WorkItem>
  readonly threads: ReadonlyMap<string, AnnotationThread>
  readonly suggestions: ReadonlyMap<string, Suggestion>
  /** P6：画布的按元素建议。 */
  readonly elementSuggestions: ReadonlyMap<string, ElementSuggestion>
}

export const EMPTY_WORK_ITEMS: WorkItemProjection = Object.freeze({
  seq: 0,
  items: new Map(),
  threads: new Map(),
  suggestions: new Map(),
  elementSuggestions: new Map(),
})

function projectedItem(
  items: ReadonlyMap<WorkItemId, WorkItem>,
  seq: number,
  workItemId: WorkItemId,
): WorkItem {
  const item = items.get(workItemId)
  if (item === undefined) throw new ProjectionError(seq, `工作项不存在：${workItemId}`)
  return item
}

function projectedThread(
  threads: ReadonlyMap<string, AnnotationThread>,
  seq: number,
  threadId: string,
): AnnotationThread {
  const thread = threads.get(threadId)
  if (thread === undefined) throw new ProjectionError(seq, `批注不存在：${threadId}`)
  return thread
}

function projectedSuggestion(
  suggestions: ReadonlyMap<string, Suggestion>,
  seq: number,
  suggestionId: string,
): Suggestion {
  const suggestion = suggestions.get(suggestionId)
  if (suggestion === undefined) throw new ProjectionError(seq, `建议不存在：${suggestionId}`)
  return suggestion
}

export function projectWorkItems(base: WorkItemProjection, events: readonly DomainEvent[]): WorkItemProjection {
  if (events.length === 0) return base

  const items = new Map(base.items)
  const threads = new Map(base.threads)
  const suggestions = new Map(base.suggestions)
  // P6：suggestion.elements_proposed 的折叠与画布重定位待实现（见文件头第四条）。
  const elementSuggestions = new Map(base.elementSuggestions)
  let seq = base.seq

  for (const event of events) {
    if (event.seq <= seq) {
      throw new ProjectionError(event.seq, `事件序号必须严格递增（当前 ${seq}）`)
    }
    seq = event.seq

    switch (event.type) {
      case 'workitem.created': {
        const item = event.payload.item
        if (items.has(item.workItemId)) {
          throw new ProjectionError(event.seq, `工作项已存在：${item.workItemId}`)
        }
        items.set(item.workItemId, item)
        break
      }
      case 'workitem.revised': {
        const current = projectedItem(items, event.seq, event.payload.workItemId)
        if (event.payload.revision !== current.revision + 1) {
          throw new ProjectionError(
            event.seq,
            `工作项版本必须是 ${current.revision + 1}，不是 ${event.payload.revision}`,
          )
        }
        const revised: WorkItem = {
          ...current,
          revision: event.payload.revision,
          text: event.payload.text,
          updatedAt: event.at,
        }
        items.set(revised.workItemId, revised)
        for (const thread of threads.values()) {
          if (thread.workItemId !== revised.workItemId || thread.anchor === null) continue
          const relocated = relocateAnchor(revised.text, revised.revision, thread.anchor)
          threads.set(thread.threadId, {
            ...thread,
            anchor: relocated.anchor,
            anchorStatus: relocated.status,
          })
        }
        for (const suggestion of suggestions.values()) {
          if (suggestion.workItemId !== revised.workItemId || suggestion.status !== 'open') continue
          const relocated = relocateAnchor(revised.text, revised.revision, suggestion.anchor)
          suggestions.set(
            suggestion.suggestionId,
            relocated.status === 'stale'
              ? { ...suggestion, status: 'stale', resolvedAt: event.at }
              : { ...suggestion, anchor: relocated.anchor },
          )
        }
        break
      }
      case 'annotation.added': {
        const thread = event.payload.thread
        projectedItem(items, event.seq, thread.workItemId)
        if (threads.has(thread.threadId)) {
          throw new ProjectionError(event.seq, `批注已存在：${thread.threadId}`)
        }
        threads.set(thread.threadId, thread)
        break
      }
      case 'annotation.replied': {
        const thread = projectedThread(threads, event.seq, event.payload.threadId)
        threads.set(thread.threadId, {
          ...thread,
          comments: [...thread.comments, event.payload.comment],
        })
        break
      }
      case 'annotation.resolved': {
        const thread = projectedThread(threads, event.seq, event.payload.threadId)
        threads.set(thread.threadId, { ...thread, resolved: event.payload.resolved })
        break
      }
      case 'annotation.asked': {
        const thread = projectedThread(threads, event.seq, event.payload.threadId)
        threads.set(thread.threadId, {
          ...thread,
          askedAt: event.at,
          askedSessionId: event.payload.sessionId,
        })
        break
      }
      case 'suggestion.proposed': {
        const suggestion = event.payload.suggestion
        projectedItem(items, event.seq, suggestion.workItemId)
        if (suggestions.has(suggestion.suggestionId)) {
          throw new ProjectionError(event.seq, `建议已存在：${suggestion.suggestionId}`)
        }
        suggestions.set(suggestion.suggestionId, suggestion)
        break
      }
      case 'suggestion.resolved': {
        const suggestion = projectedSuggestion(suggestions, event.seq, event.payload.suggestionId)
        if (suggestion.status !== 'open') {
          throw new ProjectionError(event.seq, `建议状态是 ${suggestion.status}，不是 open`)
        }
        suggestions.set(suggestion.suggestionId, {
          ...suggestion,
          status: event.payload.status,
          resolvedAt: event.at,
        })
        break
      }
      // 工作项模块之外的事件只推进 seq。
      default:
        break
    }
  }

  return { seq, items, threads, suggestions, elementSuggestions }
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

export function workItemView(projection: WorkItemProjection, workItemId: WorkItemId): WorkItemView | null {
  const item = projection.items.get(workItemId)
  if (item === undefined) return null

  const threads = [...projection.threads.values()]
    .filter((thread) => thread.workItemId === workItemId)
    .sort((left, right) => (
      (left.anchor?.startLine ?? 0) - (right.anchor?.startLine ?? 0) || compareText(left.createdAt, right.createdAt)
    ))
  const suggestions = [...projection.suggestions.values()]
    .filter((suggestion) => suggestion.workItemId === workItemId)
    .sort((left, right) => compareText(left.createdAt, right.createdAt))

  const elementSuggestions = [...projection.elementSuggestions.values()]
    .filter((suggestion) => suggestion.workItemId === workItemId)
    .sort((left, right) => compareText(left.createdAt, right.createdAt))

  return { item, threads, suggestions, elementSuggestions }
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
  // P6
  'wrong_kind',
  'invalid_scene',
  'invalid_element',
  'duplicate_element',
  'stale_element',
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
  /** P6：在图表或画布上点元素批注。 */
  addElementAnnotation(input: {
    readonly workItemId: WorkItemId
    readonly element: ElementAnchor
    readonly body: string
    readonly author: WorkItemAuthor
  }): Promise<{ readonly threadId: string }>
  /** P6：画布按元素提建议。 */
  proposeElements(input: {
    readonly workItemId: WorkItemId
    readonly changes: readonly ElementChange[]
    readonly author: WorkItemAuthor
    readonly threadId: string | null
    readonly rationale: string
  }): Promise<{ readonly suggestionId: string }>
  /** P6：画布保存，落后时按元素三方合并。 */
  reviseCanvas(input: {
    readonly workItemId: WorkItemId
    readonly baseRevision: number
    readonly text: string
  }): Promise<{ readonly revision: number; readonly mergedFrom: number | null; readonly conflicts: readonly string[] }>
}

const ASK_TOPIC_SUFFIX = '\n请用 cowork_work_item 的 suggest 提交建议：只提建议，不要直接改文件。'
const ASK_TOPIC_QUOTE_CHARS = 40

export function createWorkItemCommands(deps: WorkItemCommandDeps): WorkItemCommands {
  const { projectId, ports } = deps

  const snapshot = async (): Promise<WorkItemProjection> => projectWorkItems(
    EMPTY_WORK_ITEMS,
    await ports.events.read(),
  )

  const append = async (events: readonly NewDomainEvent[]): Promise<void> => {
    const written = await ports.events.append(events)
    for (const event of written) ports.publisher.publish(projectId, { type: 'event', event })
  }

  const itemOrThrow = (projection: WorkItemProjection, workItemId: WorkItemId): WorkItem => {
    const item = projection.items.get(workItemId)
    if (item === undefined) throw new WorkItemError('unknown_item', `工作项不存在：${workItemId}`)
    return item
  }

  const threadOrThrow = (projection: WorkItemProjection, threadId: string): AnnotationThread => {
    const thread = projection.threads.get(threadId)
    if (thread === undefined) throw new WorkItemError('unknown_thread', `批注不存在：${threadId}`)
    return thread
  }

  const suggestionOrThrow = (projection: WorkItemProjection, suggestionId: string): Suggestion => {
    const suggestion = projection.suggestions.get(suggestionId)
    if (suggestion === undefined) throw new WorkItemError('unknown_suggestion', `建议不存在：${suggestionId}`)
    return suggestion
  }

  return {
    async addAnnotation(input) {
      const projection = await snapshot()
      const item = itemOrThrow(projection, input.workItemId)
      const body = input.body.trim()
      if (body === '') throw new WorkItemError('empty_body', '批注正文不能为空')
      if (input.anchor.revision !== item.revision) {
        throw new WorkItemError(
          'stale_revision',
          `锚点版本是 ${input.anchor.revision}，工作项是 ${item.revision}`,
        )
      }
      const relocated = relocateAnchor(item.text, item.revision, input.anchor)
      if (relocated.status === 'stale') {
        throw new WorkItemError('anchor_not_found', '锚点原文不在当前文档里')
      }

      const now = ports.clock.now()
      const threadId = deps.newThreadId()
      const thread: AnnotationThread = {
        threadId,
        workItemId: item.workItemId,
        anchor: relocated.anchor,
        element: null,
        anchorStatus: 'exact',
        comments: [{
          commentId: deps.newCommentId(),
          author: input.author,
          body,
          createdAt: now,
        }],
        resolved: false,
        askedAt: null,
        askedSessionId: null,
        createdAt: now,
      }
      await append([{ at: now, projectId, type: 'annotation.added', actor: input.author, payload: { thread } }])
      return { threadId }
    },

    async reply(input) {
      const projection = await snapshot()
      const thread = threadOrThrow(projection, input.threadId)
      const body = input.body.trim()
      if (body === '') throw new WorkItemError('empty_body', '回复正文不能为空')

      const now = ports.clock.now()
      const comment: AnnotationComment = {
        commentId: deps.newCommentId(),
        author: input.author,
        body,
        createdAt: now,
      }
      await append([{
        at: now,
        projectId,
        type: 'annotation.replied',
        actor: input.author,
        payload: { threadId: thread.threadId, comment },
      }])
      return { commentId: comment.commentId }
    },

    async resolveThread(input) {
      const projection = await snapshot()
      const thread = threadOrThrow(projection, input.threadId)
      await append([{
        at: ports.clock.now(),
        projectId,
        type: 'annotation.resolved',
        actor: 'user',
        payload: { threadId: thread.threadId, resolved: input.resolved },
      }])
    },

    async askTopic(input) {
      const projection = await snapshot()
      const thread = threadOrThrow(projection, input.threadId)
      const item = itemOrThrow(projection, thread.workItemId)
      const sessionId = await deps.resolveSession(item)
      if (sessionId === null) throw new WorkItemError('no_session', `工作项没有可投递的主题会话：${item.workItemId}`)

      const lastBody = thread.comments.at(-1)?.body ?? ''
      if (thread.anchor === null) throw new NotImplementedError('askTopic 画布批注（P6）')
      const quote = Array.from(thread.anchor.quote.replace(/\r\n|\r|\n/g, ' '))
        .slice(0, ASK_TOPIC_QUOTE_CHARS)
        .join('')
      const text = `【批注】${item.title} 第 ${thread.anchor.startLine} 行「${quote}」：${lastBody}${ASK_TOPIC_SUFFIX}`

      // prompt 抛错原样抛出：投递没发生就不记 asked。
      await ports.sessions.prompt({ sessionId, mode: 'queue', text })
      await append([{
        at: ports.clock.now(),
        projectId,
        type: 'annotation.asked',
        actor: 'user',
        payload: { threadId: thread.threadId, sessionId },
      }])
      return { sessionId }
    },

    async propose(input) {
      const projection = await snapshot()
      const item = itemOrThrow(projection, input.workItemId)
      if (input.threadId !== null) threadOrThrow(projection, input.threadId)
      if (input.anchor.revision !== item.revision) {
        throw new WorkItemError(
          'stale_revision',
          `锚点版本是 ${input.anchor.revision}，工作项是 ${item.revision}`,
        )
      }
      const relocated = relocateAnchor(item.text, item.revision, input.anchor)
      if (relocated.status === 'stale') {
        throw new WorkItemError('anchor_not_found', '锚点原文不在当前文档里')
      }
      if (input.replacement === relocated.anchor.quote) {
        throw new WorkItemError('no_change', '替换文本与原文相同')
      }

      const now = ports.clock.now()
      const suggestionId = deps.newSuggestionId()
      const suggestion: Suggestion = {
        suggestionId,
        workItemId: item.workItemId,
        threadId: input.threadId,
        anchor: relocated.anchor,
        replacement: input.replacement,
        author: input.author,
        rationale: input.rationale,
        status: 'open',
        createdAt: now,
        resolvedAt: null,
      }
      await append([{
        at: now,
        projectId,
        type: 'suggestion.proposed',
        actor: input.author,
        payload: { suggestion },
      }])
      return { suggestionId }
    },

    async resolveSuggestion(input) {
      const projection = await snapshot()
      const suggestion = suggestionOrThrow(projection, input.suggestionId)
      if (suggestion.status !== 'open') {
        throw new WorkItemError('not_open', `建议状态是 ${suggestion.status}，不是 open`)
      }
      const item = itemOrThrow(projection, suggestion.workItemId)
      const now = ports.clock.now()

      if (!input.accept) {
        await append([{
          at: now,
          projectId,
          type: 'suggestion.resolved',
          actor: 'user',
          payload: { suggestionId: suggestion.suggestionId, status: 'rejected' },
        }])
        return { revision: item.revision }
      }

      const applied = applySuggestion(item.text, item.revision, {
        anchor: suggestion.anchor,
        replacement: suggestion.replacement,
      })
      if (!applied.ok) throw new WorkItemError('anchor_not_found', '建议的原文不在当前文档里')

      const revision = item.revision + 1
      // 同一次 append 先 resolved 再 revised：被接受的建议不会在重定位里被标 stale。
      await append([
        {
          at: now,
          projectId,
          type: 'suggestion.resolved',
          actor: 'user',
          payload: { suggestionId: suggestion.suggestionId, status: 'accepted' },
        },
        {
          at: now,
          projectId,
          type: 'workitem.revised',
          actor: 'user',
          payload: { workItemId: item.workItemId, revision, text: applied.text, source: 'suggestion' },
        },
      ])
      return { revision }
    },

    async revise(input) {
      const projection = await snapshot()
      const item = itemOrThrow(projection, input.workItemId)
      if (input.baseRevision !== item.revision) {
        throw new WorkItemError(
          'stale_revision',
          `工作项版本是 ${item.revision}，不是 ${input.baseRevision}`,
        )
      }
      if (input.text === item.text) throw new WorkItemError('no_change', '内容没有变化')

      const revision = item.revision + 1
      await append([{
        at: ports.clock.now(),
        projectId,
        type: 'workitem.revised',
        actor: input.source === 'topic' ? 'topic' : 'user',
        payload: { workItemId: item.workItemId, revision, text: input.text, source: input.source },
      }])
      return { revision }
    },

    async addElementAnnotation(_input) {
      throw new NotImplementedError('addElementAnnotation（P6）')
    },

    async proposeElements(_input) {
      throw new NotImplementedError('proposeElements（P6）')
    },

    async reviseCanvas(_input) {
      throw new NotImplementedError('reviseCanvas（P6）')
    },
  }
}
