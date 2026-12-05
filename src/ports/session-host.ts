/**
 * 会话宿主端口：路由器投递、看门狗观察、消息总线唤醒都经这里，核心代码不碰宿主 API。
 *
 * 宿主适配器对应 DSH 的 sessionController / session/list / prompt(queue|steer) /
 * session/updateQueue / agent.inject；原型适配器可以内存模拟，或经调试端口连真实 DSH。
 */
import type { IsoTime, SessionId, TopicId } from '../protocol/index.ts'

/** session/list 里一行的观察值。 */
export interface ObservedSession {
  readonly sessionId: SessionId
  readonly running: boolean
  readonly archived: boolean
  /** 最近一次回合事件的时间。 */
  readonly lastEventAt: IsoTime | null
  /** 上下文用量（展示近似值）；没有 token-meter 时为 null。 */
  readonly contextTokens: number | null
  readonly contextWindow: number | null
  /** 会话累计 token 用量，用于按任务记账。 */
  readonly totalTokens: number | null
  /** 已排队、尚未被处理的消息 id。 */
  readonly queuedMessageIds: readonly string[]
  /** 会话正挂在宿主审批上时，审批开始的时间；没有待决审批为 null（P2 加）。 */
  readonly pendingApprovalSince: IsoTime | null
}

export type DeliveryMode = 'queue' | 'steer'

export interface SessionHost {
  listSessions(): Promise<readonly ObservedSession[]>
  /** 为主题新建会话；轮换时传入 handoff 作为种子。 */
  createTopicSession(input: { readonly topicId: TopicId; readonly title: string; readonly seed: string }): Promise<SessionId>
  /** 投递一条消息；返回宿主侧的消息 id，用于撤回。 */
  prompt(input: { readonly sessionId: SessionId; readonly text: string; readonly mode: DeliveryMode }): Promise<string>
  /** 撤回尚未开始处理的排队消息；已开始处理时返回 false。 */
  retract(input: { readonly sessionId: SessionId; readonly hostMessageId: string }): Promise<boolean>
  /** 静默并入 master 下一回合（agent.inject，best-effort，不唤醒）。 */
  injectIntoMaster(text: string): Promise<void>
  /** 唤醒 master 开一轮。 */
  wakeMaster(text: string): Promise<void>
  archiveSession(sessionId: SessionId): Promise<void>
}
