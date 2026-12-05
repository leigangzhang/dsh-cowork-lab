/**
 * 消息总线：会话之间所有消息的通道。插件先消费，只有需要决定的消息才写成收件箱条目。纯函数；
 * 规则以 tests/rules/bus.test.ts 为准（P2）。
 *
 * 唤醒策略：urgent 立即投递；其余需要唤醒的在 WAKE_BATCH_WINDOW_SECONDS 窗口内合批；不唤醒的 normal 及以上
 * 经 agent.inject 静默并入 master 下一回合（best-effort，丢失由下一次摘要兜底）；low 只记账、并入周期摘要。
 * 每批 ≤ WAKE_BATCH_MAX 条。幂等：投递键 = msgId + 目标会话。
 *
 * 一、classifyMessage(message, context)：
 *  1. 发给主题（to.role = topic）：
 *     - 下行 kind → deliver；mode：steer、cancel、status-query 用 steer（插队到当前回合），assign、answer 用 queue。
 *     - 上行 kind → 抛 BusError('topic_to_topic')：主题之间不互发消息（主文档已定）。
 *  2. 发给插件（to.role = plugin）→ record。
 *  3. 发给 master：
 *     - 下行 kind → record（不该出现，只记账）。
 *     - 上行 kind 按下表；表里「唤醒」的时机 = priority 为 urgent 时 'now'，否则 'window'；
 *       「静默」= priority 为 low 时 record，否则 inject。
 *
 * | kind           | 处置                                                                 |
 * |----------------|----------------------------------------------------------------------|
 * | progress       | record（调度器更新进度账本，并入摘要）                               |
 * | done           | highRiskMerge → inbox merge-high-risk + 唤醒；否则 crossTopicConflict → 唤醒（wake）；否则静默 |
 * | question       | 唤醒（wake），master 回答                                            |
 * | blocker        | inbox blocker，wake = 'none'：用户在收件箱里回复，不唤醒 master（P1 ee194f02 已定：审批挂起只进收件箱） |
 * | conflict       | 唤醒（wake），master 二选一：排序或集成任务                          |
 * | replan-request | autonomy = auto → 静默（规划器自动批准）；否则唤醒（wake）           |
 *
 * 二、takeWakeBatch(pending, now)：从待唤醒队列里取出这一批。
 *  1. 去重：dedupeKey 相同（非 null）的只保留 createdAt 最晚的一条（相同时保留输入里靠后的），
 *     其余按输入顺序放进 superseded。
 *  2. 余下的排序：priority 高的在前（urgent > high > normal > low），再按 createdAt 早的在前，再按输入顺序。
 *  3. 到期 = 余下的里有 wake 为 'now' 的，或最早的 createdAt ≤ now − WAKE_BATCH_WINDOW_SECONDS。
 *     到期时 send = 排序后的前 WAKE_BATCH_MAX 条；否则 send 为空。
 *  4. nextDueAt：余下没发出的为空 → null；本次发了且还有剩 → now（下一 tick 继续发）；
 *     本次没发 → 余下最早的 createdAt + WAKE_BATCH_WINDOW_SECONDS。时间都写成 Date#toISOString() 的格式。
 */
import type { Autonomy, InboxKind, IsoTime, Message, MessageId, MessagePriority } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

export const WAKE_BATCH_WINDOW_SECONDS = 60
export const WAKE_BATCH_MAX = 5

export interface BusContext {
  readonly autonomy: Autonomy
  /** done 上报是否涉及高敏感合并。 */
  readonly highRiskMerge: boolean
  /** done 上报是否与其他主题的写集合冲突。 */
  readonly crossTopicConflict: boolean
}

export type WakeTiming = 'now' | 'window'

export type BusDisposition =
  | { readonly kind: 'record' }
  | { readonly kind: 'inject' }
  | { readonly kind: 'wake'; readonly batch: WakeTiming }
  | { readonly kind: 'inbox'; readonly inboxKind: InboxKind; readonly wake: WakeTiming | 'none' }
  | { readonly kind: 'deliver'; readonly mode: 'queue' | 'steer' }

export function classifyMessage(_message: Message, _context: BusContext): BusDisposition {
  throw new NotImplementedError('classifyMessage')
}

/** 待唤醒队列里的一条：classifyMessage 判为唤醒（wake，或 inbox 且 wake ≠ none）的消息。 */
export interface PendingWake {
  readonly msgId: MessageId
  readonly priority: MessagePriority
  readonly dedupeKey: string | null
  readonly createdAt: IsoTime
  readonly wake: WakeTiming
}

export interface WakeBatch {
  /** 本批唤醒 master 时带上的消息，按排序。 */
  readonly send: readonly MessageId[]
  /** 被同 dedupeKey 的更新消息取代、不再发送的。 */
  readonly superseded: readonly MessageId[]
  /** 下一次需要检查的时间；队列空时为 null。 */
  readonly nextDueAt: IsoTime | null
}

export function takeWakeBatch(_pending: readonly PendingWake[], _now: IsoTime): WakeBatch {
  throw new NotImplementedError('takeWakeBatch')
}

/** 投递键：同一消息对同一会话只投一次。 */
export function deliveryKey(msgId: MessageId, sessionId: string): string {
  return `${msgId}@${sessionId}`
}
