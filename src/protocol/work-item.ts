/**
 * 工作项、批注与建议（P4）。
 *
 * 工作项是主题产出的一份 Markdown 文档，在宿主右侧栏的独立标签里打开（每个文档一个标签）。
 * 阅读态由宿主渲染，Cowork 在上面叠一层批注：
 * - 批注锚点 = 原文 + 上下文 + 行号（TextAnchor）。文档改动后按原文与上下文重新找位置，
 *   找到就更新行号（moved），找不到就标为失效（stale），不丢批注。
 * - 模型（主题）对文档的修改走建议模式：先提出 Suggestion（锚点 + 替换文本），用户接受才改文档，拒绝就丢弃。
 *
 * 与 dsh-cowork 现有工作项（src/panel/artifact-contract.ts 的 ArtifactAnchor line-range）的关系：
 * TextAnchor 对应 line-range 的 quote / contextBefore / contextAfter / startLine / endLine，
 * 迁回时 line-range 锚点按本文件的规则重定位；其他锚点种类（图表节点、画布元素）P4 不动。
 *
 * 改动本文件属于协议变更（AGENTS.md「协议不可擅改」）。
 */
import type { IsoTime, PlanId, RepoPath, SessionId, TaskId, WorkItemId } from './model.ts'

/** 锚点两侧各保留的上下文长度（UTF-16 码元）。 */
export const ANCHOR_CONTEXT_CHARS = 32

/**
 * 文字锚点：选区在某个文档版本里的原文、前后文和行号。位置都按 UTF-16 码元算（JS 字符串下标）。
 * 只有原文是必须的：重定位先找原文，再用上下文和行号在多个候选里挑。
 */
export interface TextAnchor {
  /** 选中的原文；非空。 */
  readonly quote: string
  /** 原文之前最多 ANCHOR_CONTEXT_CHARS 个码元（文档开头处更短）。 */
  readonly prefix: string
  /** 原文之后最多 ANCHOR_CONTEXT_CHARS 个码元。 */
  readonly suffix: string
  /** 原文第一个字符所在行（从 1 开始）。 */
  readonly startLine: number
  /** 原文最后一个字符所在行。 */
  readonly endLine: number
  /** 锚点对应的文档版本。 */
  readonly revision: number
}

/** exact：位置和上下文都没变；moved：原文还在但位置或上下文变了；stale：原文找不到了。 */
export const ANCHOR_STATUSES = ['exact', 'moved', 'stale'] as const
export type AnchorStatus = (typeof ANCHOR_STATUSES)[number]

export type WorkItemAuthor = 'user' | 'master' | 'topic'

export interface WorkItem {
  readonly workItemId: WorkItemId
  /** 产出它的计划与任务；手动打开的文档为 null。 */
  readonly planId: PlanId | null
  readonly taskId: TaskId | null
  readonly title: string
  readonly path: RepoPath
  /** P4 只有 Markdown。 */
  readonly kind: 'markdown'
  /** 当前全文。 */
  readonly text: string
  /** 版本号，从 1 开始，每次改动 + 1。 */
  readonly revision: number
  readonly createdAt: IsoTime
  readonly updatedAt: IsoTime
}

export interface AnnotationComment {
  readonly commentId: string
  readonly author: WorkItemAuthor
  readonly body: string
  readonly createdAt: IsoTime
}

/** 一条批注 = 锚点 + 讨论串。 */
export interface AnnotationThread {
  readonly threadId: string
  readonly workItemId: WorkItemId
  /** 最近一次重定位后的锚点；stale 时保留最后一次找到的锚点。 */
  readonly anchor: TextAnchor
  readonly anchorStatus: AnchorStatus
  readonly comments: readonly AnnotationComment[]
  readonly resolved: boolean
  /** 最近一次「让主题修改」的时间与会话；没有为 null。 */
  readonly askedAt: IsoTime | null
  readonly askedSessionId: SessionId | null
  readonly createdAt: IsoTime
}

/** open：待处理；accepted / rejected：用户已处理；stale：文档改动后原文找不到了，不能再接受。 */
export const SUGGESTION_STATUSES = ['open', 'accepted', 'rejected', 'stale'] as const
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number]

/** 建议模式的一处修改：把锚点原文替换为 replacement（删除即空串；插入用「原文 + 新增」表达）。 */
export interface Suggestion {
  readonly suggestionId: string
  readonly workItemId: WorkItemId
  /** 回应的批注；主题主动提出时为 null。 */
  readonly threadId: string | null
  readonly anchor: TextAnchor
  readonly replacement: string
  readonly author: WorkItemAuthor
  /** 一句话说明为什么这样改；可以为空串。 */
  readonly rationale: string
  readonly status: SuggestionStatus
  readonly createdAt: IsoTime
  readonly resolvedAt: IsoTime | null
}

/** 文档改动的来源。 */
export const REVISION_SOURCES = ['user', 'suggestion', 'topic'] as const
export type RevisionSource = (typeof REVISION_SOURCES)[number]

/** 工作项事件的载荷；并入 events.ts 的 EventPayloads。 */
export interface WorkItemEventPayloads {
  'workitem.created': { readonly item: WorkItem }
  /** 整篇替换；revision 必须是当前 + 1。 */
  'workitem.revised': {
    readonly workItemId: WorkItemId
    readonly revision: number
    readonly text: string
    readonly source: RevisionSource
  }
  'annotation.added': { readonly thread: AnnotationThread }
  'annotation.replied': { readonly threadId: string; readonly comment: AnnotationComment }
  'annotation.resolved': { readonly threadId: string; readonly resolved: boolean }
  /** 「让主题修改」：批注已排队投给主题会话。 */
  'annotation.asked': { readonly threadId: string; readonly sessionId: SessionId }
  'suggestion.proposed': { readonly suggestion: Suggestion }
  'suggestion.resolved': { readonly suggestionId: string; readonly status: 'accepted' | 'rejected' }
}

/** 面板读一个工作项的视图。 */
export interface WorkItemView {
  readonly item: WorkItem
  /** 按锚点 startLine 升序，同行按 createdAt。 */
  readonly threads: readonly AnnotationThread[]
  /** 全部状态，按 createdAt。 */
  readonly suggestions: readonly Suggestion[]
}
