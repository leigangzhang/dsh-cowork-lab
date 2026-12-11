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
import type {
  DomainEvent,
  NewDomainEvent,
  NotificationEntry,
  NotificationsView,
  ProjectId,
  TopicProfile,
} from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import type { Projection } from './plan-projection.ts'

export interface NotificationsInput {
  readonly events: readonly DomainEvent[]
  readonly projection: Pick<Projection, 'plans' | 'features' | 'tasks' | 'assignments' | 'proposals'>
  readonly topics: readonly TopicProfile[]
  readonly limit?: number
}

const DEFAULT_NOTIFICATION_LIMIT = 20

function readUpToSeqOf(events: readonly DomainEvent[]): number {
  let readUpToSeq = 0
  for (const event of events) {
    if (event.type === 'notification.read' && event.payload.upToSeq > readUpToSeq) {
      readUpToSeq = event.payload.upToSeq
    }
  }
  return readUpToSeq
}

export function notificationsView(input: NotificationsInput): NotificationsView {
  const { projection, topics } = input
  const topicTitles = new Map(topics.map((topic) => [topic.topicId, topic.title]))
  const topicName = (topicId: string): string => topicTitles.get(topicId) ?? topicId
  const subject = (taskId: string): string => {
    const task = projection.tasks.get(taskId)
    if (task === undefined) return taskId
    const feature = projection.features.get(task.featureId)
    const topicId = feature?.topicId ?? null
    if (topicId !== null) {
      const title = topicTitles.get(topicId)
      if (title !== undefined) return title
    }
    return `${taskId} ${task.title}`
  }

  const readUpToSeq = readUpToSeqOf(input.events)
  const rotationCounts = new Map<string, number>()
  const entries: NotificationEntry[] = []
  const ordered = [...input.events].sort((left, right) => left.seq - right.seq)
  for (const event of ordered) {
    let entry: Omit<NotificationEntry, 'seq' | 'at' | 'unread'> | null = null
    if (event.type === 'task.status_changed' && event.payload.to === 'done' && event.payload.cause === 'merged') {
      const taskId = event.payload.taskId
      const task = projection.tasks.get(taskId)
      const feature = task === undefined ? undefined : projection.features.get(task.featureId)
      entry = {
        kind: 'merged',
        text: `${subject(taskId)} 合入 main`,
        planId: task?.planId ?? null,
        taskId,
        topicId: feature?.topicId ?? null,
      }
    } else if (event.type === 'assignment.dispatched') {
      const assignment = projection.assignments.get(event.payload.assignmentId)
      if (assignment === undefined) continue
      const taskId = assignment.taskId
      const task = projection.tasks.get(taskId)
      const topicId = event.payload.topicId
      if (event.payload.route === 'rotate') {
        const count = (rotationCounts.get(topicId) ?? 0) + 1
        rotationCounts.set(topicId, count)
        entry = {
          kind: 'rotated',
          text: `${topicName(topicId)} 轮换到续 ${count}`,
          planId: task?.planId ?? null,
          taskId,
          topicId,
        }
      } else {
        entry = {
          kind: 'started',
          text: `${topicName(topicId)} 开工 ${taskId}`,
          planId: task?.planId ?? null,
          taskId,
          topicId,
        }
      }
    } else if (event.type === 'plan.status_changed'
      && (event.payload.to === 'done' || event.payload.to === 'cancelled')) {
      const plan = projection.plans.get(event.payload.planId)
      const state = event.payload.to === 'done' ? '已完成' : '已取消'
      entry = {
        kind: 'plan_done',
        text: `计划 v${event.payload.rev} · ${plan?.goal ?? event.payload.planId} ${state}`,
        planId: event.payload.planId,
        taskId: null,
        topicId: null,
      }
    } else if (event.type === 'plan.patch_resolved' && event.payload.status === 'applied') {
      const proposal = projection.proposals.get(event.payload.proposalId)
      entry = {
        kind: 'patch_applied',
        text: `补丁已应用：计划 v${String(event.payload.toRev)}`,
        planId: proposal?.planId ?? null,
        taskId: null,
        topicId: null,
      }
    }
    if (entry === null) continue
    entries.push({ ...entry, seq: event.seq, at: event.at, unread: event.seq > readUpToSeq })
  }

  const unread = entries.filter((entry) => entry.unread).length
  entries.sort((left, right) => right.seq - left.seq)
  const limit = input.limit ?? DEFAULT_NOTIFICATION_LIMIT
  return { entries: entries.slice(0, limit), unread, readUpToSeq }
}

export interface NotificationCommands {
  markRead(upToSeq: number): Promise<{ readonly ok: boolean; readonly readUpToSeq: number }>
}

export function createNotificationCommands(deps: { readonly projectId: ProjectId; readonly ports: Ports }): NotificationCommands {
  return {
    markRead: async (upToSeq) => {
      const events = await deps.ports.events.read()
      const current = readUpToSeqOf(events)
      if (current >= upToSeq) return { ok: true, readUpToSeq: current }
      const event: NewDomainEvent = {
        at: deps.ports.clock.now(),
        projectId: deps.projectId,
        type: 'notification.read',
        actor: 'user',
        payload: { upToSeq },
      }
      const written = await deps.ports.events.append([event])
      for (const item of written) deps.ports.publisher.publish(deps.projectId, { type: 'event', event: item })
      return { ok: true, readUpToSeq: upToSeq }
    },
  }
}
