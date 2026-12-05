/**
 * 消息总线：会话之间所有消息的通道。插件先消费，只有需要决定的消息才写成收件箱条目并唤醒 master。
 *
 * 唤醒策略：urgent 立即投递；high 在 1 分钟窗口内合批；normal 经 agent.inject 静默并入 master
 * 下一回合（best-effort，丢失由下一次摘要兜底）；low 只记账、并入周期摘要。每批 ≤ 5 条。
 * 幂等：投递键 = msgId + 目标会话。
 *
 * | kind           | 谁先处理                     | 是否唤醒 master |
 * |----------------|------------------------------|-----------------|
 * | progress       | 调度器更新进度账本           | 否，并入摘要    |
 * | done           | 调度器推进状态、触发评审     | 只有高敏感合并或跨主题冲突 |
 * | question       | —                            | 是，needsReply  |
 * | blocker        | 定时器暂停租约计时           | 是              |
 * | conflict       | 调度器暂停冲突方             | 是              |
 * | replan-request | 规划器                       | 只有超出自动批准范围 |
 *
 * P2 实现；P0 只定接口。
 */
import type { Autonomy, InboxKind, Message, MessageId } from '../protocol/index.ts'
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

export type BusDisposition =
  | { readonly kind: 'record' }
  | { readonly kind: 'inject' }
  | { readonly kind: 'wake'; readonly batch: 'now' | 'window' }
  | { readonly kind: 'inbox'; readonly inboxKind: InboxKind; readonly wake: 'now' | 'window' }
  | { readonly kind: 'deliver'; readonly mode: 'queue' | 'steer' }

export function classifyMessage(_message: Message, _context: BusContext): BusDisposition {
  throw new NotImplementedError('classifyMessage')
}

/** 投递键：同一消息对同一会话只投一次。 */
export function deliveryKey(msgId: MessageId, sessionId: string): string {
  return `${msgId}@${sessionId}`
}
