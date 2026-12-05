/**
 * 面板接口与 SSE 事件。
 *
 * 面板（浏览器端）只读投影、只经下面的 HTTP 路由改状态；实时刷新走一条 SSE 流
 * （参照 dsh-context 插件与工作项已有的 cowork.artifact.events）。每条请求都带宿主给的
 * sessionId，插件据此找到项目。
 *
 * 原型里由 web/ 的宿主模拟实现同一组接口；迁回插件时由宿主适配器实现。
 */
import type {
  Assignment,
  Feature,
  InboxItemId,
  IsoTime,
  Message,
  MessagePriority,
  Plan,
  PlanId,
  ProjectId,
  RunParams,
  SessionId,
  Task,
  TaskId,
} from './model.ts'
import type { DomainEvent } from './events.ts'

export const PROTOCOL_VERSION = '0.1.0'

// ---------------------------------------------------------------------------
// 收件箱：所有审核项只进收件箱，一行一项，原位展开一项。
// ---------------------------------------------------------------------------

export const INBOX_KINDS = ['plan-approval', 'question', 'blocker', 'conflict', 'replan', 'merge-high-risk', 'alert'] as const
export type InboxKind = (typeof INBOX_KINDS)[number]

export interface InboxAction {
  readonly actionId: string
  readonly label: string
  /** 主操作只有一个。 */
  readonly primary: boolean
}

export interface InboxItem {
  readonly itemId: InboxItemId
  readonly kind: InboxKind
  readonly priority: MessagePriority
  /** 一行标题。 */
  readonly title: string
  /** 原位展开后的正文（Markdown）。 */
  readonly body: string
  readonly planId: PlanId | null
  readonly taskId: TaskId | null
  /** 来源消息。 */
  readonly msgId: Message['msgId'] | null
  /** 会话直达入口（P2，看门狗告警用）；没有时缺省或为 null。 */
  readonly sessionId?: SessionId | null
  readonly actions: readonly InboxAction[]
  readonly createdAt: IsoTime
  readonly resolvedAt: IsoTime | null
}

// ---------------------------------------------------------------------------
// 投影视图
// ---------------------------------------------------------------------------

/** 面板首屏需要的全部数据；SSE 断线重连后也先拉一次快照。 */
export interface PanelSnapshot {
  readonly protocolVersion: typeof PROTOCOL_VERSION
  readonly projectId: ProjectId
  /** 快照对应的最后一条事件 seq；SSE 从它之后续传。 */
  readonly seq: number
  readonly plans: readonly Plan[]
  readonly features: readonly Feature[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
  readonly inbox: readonly InboxItem[]
  readonly runParams: RunParams
}

/** 活动流的一行。 */
export interface ActivityEntry {
  readonly seq: number
  readonly at: IsoTime
  readonly text: string
  readonly planId: PlanId | null
  readonly taskId: TaskId | null
}

// ---------------------------------------------------------------------------
// HTTP 路由（相对插件的 webserver 前缀）
// ---------------------------------------------------------------------------

export interface PanelRoutes {
  'GET /snapshot': { readonly query: { readonly sessionId: SessionId }; readonly response: PanelSnapshot }
  'GET /plans/:planId': {
    readonly query: { readonly sessionId: SessionId }
    readonly response: { readonly plan: Plan; readonly features: readonly Feature[]; readonly tasks: readonly Task[] }
  }
  'GET /activity': {
    readonly query: { readonly sessionId: SessionId; readonly before?: number; readonly limit?: number }
    readonly response: { readonly entries: readonly ActivityEntry[] }
  }
  'POST /inbox/:itemId/resolve': {
    readonly body: { readonly sessionId: SessionId; readonly actionId: string; readonly note?: string }
    readonly response: { readonly ok: boolean }
  }
  'POST /plans/:planId/run-params': {
    readonly body: { readonly sessionId: SessionId; readonly runParams: Partial<RunParams> }
    readonly response: { readonly ok: boolean; readonly rev: number }
  }
  'GET /events': {
    readonly query: { readonly sessionId: SessionId; readonly after?: number }
    /** text/event-stream，每条 data 是一个 {@link PanelStreamEvent}。 */
    readonly response: never
  }
}
export type PanelRoute = keyof PanelRoutes

// ---------------------------------------------------------------------------
// SSE
// ---------------------------------------------------------------------------

/** SSE 的 event 名字：浏览器端用 addEventListener 订阅。 */
export const PANEL_STREAM_NAME = 'cowork.plan.events'

export type PanelStreamEvent =
  /** 连接建立后第一条；面板据此判断是否需要重拉快照。 */
  | { readonly type: 'hello'; readonly protocolVersion: typeof PROTOCOL_VERSION; readonly seq: number }
  /** 领域事件原样推送；面板自己合进本地投影。 */
  | { readonly type: 'event'; readonly event: DomainEvent }
  /** 服务端认为客户端落后太多，要求重拉快照。 */
  | { readonly type: 'resync'; readonly reason: string }
  /** 心跳，默认 15 秒一次。 */
  | { readonly type: 'heartbeat'; readonly at: IsoTime }

export const PANEL_HEARTBEAT_SECONDS = 15
