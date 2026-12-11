/**
 * 通知（P8，协议 1.8.0，模块 notifications）：收件箱底部「通知 N」与通知流。不用处理、只需知道的事，从事件生成。
 * 规则以 tests/rules/notifications.test.ts 为准。
 *
 * 一、notificationsView({ events, projection, topics, limit }) → NotificationsView。事件按 seq 扫一遍：
 *  主语 subject(taskId)：任务所属 Feature 的 topicId 在 topics 里 → 主题 title；否则 `<taskId> <task.title>`；任务不在投影里 → taskId。
 *  主题名 topicName(topicId)：topics 里有 → title，否则 topicId。
 *  - task.status_changed 且 to = done、cause = merged → merged，text `<subject> 合入 main`，taskId，planId = 任务的，
 *    topicId = Feature 的 topicId（没有为 null）。
 *  - assignment.dispatched：taskId = 投影里该 assignment 的 taskId（找不到就跳过这条），planId = 任务的，topicId = 载荷的。
 *    route = rotate → rotated，text `<topicName> 轮换到续 <n>`，n = 到这条为止（含）该主题 rotate 派发的条数；
 *    route = create / reuse → started，text `<topicName> 开工 <taskId>`。
 *  - plan.status_changed 且 to = done → plan_done，text `计划 v<rev> · <goal> 已完成`；to = cancelled → `… 已取消`；
 *    rev 取载荷，goal 取投影里的计划（找不到就用 planId）；taskId、topicId 为 null。
 *  - plan.patch_resolved 且 status = applied → patch_applied，text `补丁已应用：计划 v<toRev>`；planId = 投影里提案的 planId
 *    （找不到为 null）；taskId、topicId 为 null。
 *  seq、at 取事件。readUpToSeq = notification.read 的 upToSeq 最大值（没有为 0）；unread = seq > readUpToSeq。
 *  entries 按 seq 降序取前 limit 条（limit 缺省 20）；unread 计数是全部未读条数。
 *
 * 二、createNotificationCommands({ projectId, ports }).markRead(upToSeq) = POST /notifications/read：
 *  当前 readUpToSeq（同上，从 ports.events.read() 算）≥ upToSeq → { ok: true, readUpToSeq: 当前 }，不写事件；
 *  否则 append notification.read { upToSeq }（actor 'user'，at = clock.now()）并推送 → { ok: true, readUpToSeq: upToSeq }。
 */
import type { Ports } from '../ports/index.ts'
import type { DomainEvent, NotificationsView, ProjectId, TopicProfile } from '../protocol/index.ts'
import type { Projection } from './plan-projection.ts'

export interface NotificationsInput {
  readonly events: readonly DomainEvent[]
  readonly projection: Pick<Projection, 'plans' | 'features' | 'tasks' | 'assignments' | 'proposals'>
  readonly topics: readonly TopicProfile[]
  readonly limit?: number
}

export function notificationsView(_input: NotificationsInput): NotificationsView {
  throw new Error('notificationsView 尚未实现（tests/rules/notifications.pending）')
}

export interface NotificationCommands {
  markRead(upToSeq: number): Promise<{ readonly ok: boolean; readonly readUpToSeq: number }>
}

export function createNotificationCommands(_deps: { readonly projectId: ProjectId; readonly ports: Ports }): NotificationCommands {
  return {
    markRead: async () => {
      throw new Error('markRead 尚未实现（tests/rules/notifications.pending）')
    },
  }
}
