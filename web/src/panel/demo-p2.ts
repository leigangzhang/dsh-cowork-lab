/**
 * 演示数据（?demo=p2，Claude 写）：统一收件箱。主题上报、看门狗告警、计划批准混在一起，
 * 按优先级 → 时间排序。条目形状与核心产出的一致（task-report.ts、reconcile.ts、inbox-resolve.ts）。原型用，可丢弃。
 */
import type { InboxAction, InboxItem } from '../../../src/protocol/index.ts'
import type { PanelDemo } from './demo.ts'

const at = (hhmm: string): string => `2026-12-05T${hhmm}:00.000Z`
const act = (actionId: string, label: string, primary = false): InboxAction => ({ actionId, label, primary })

const base = { planId: 'plan-p2', msgId: null, resolvedAt: null } as const

export const P2_INBOX: readonly InboxItem[] = [
  {
    ...base,
    itemId: 'N1',
    kind: 'plan-approval',
    priority: 'normal',
    title: '批准计划「P2 看门狗」：2 个 Feature、5 个任务',
    body: '导入自 docs/handoff/P2.md。没有高敏感任务。',
    taskId: null,
    actions: [act('approve', '批准并开始', true), act('open', '查看计划')],
    createdAt: at('09:10'),
  },
  {
    ...base,
    itemId: 'W2',
    kind: 'alert',
    priority: 'high',
    title: 'T-0016 疑似停滞：stalled，16 分钟没有进展（时限 15），询问 10 分钟无回应',
    body: 'stalled，16 分钟没有进展（时限 15），询问 10 分钟无回应。',
    taskId: 'T-0016',
    sessionId: 'mem-session-2',
    actions: [act('requeue', '重新派发', true), act('cancel', '取消任务')],
    createdAt: at('09:40'),
  },
  {
    ...base,
    itemId: 'W1',
    kind: 'alert',
    priority: 'high',
    title: 'T-0015 审批挂起：会话等待 danger-full-access 审批 6 分钟',
    body: '会话停在宿主审批上 6 分钟。看门狗不代答，请到会话里批准或拒绝。',
    taskId: 'T-0015',
    sessionId: 'mem-session-1',
    actions: [act('open_session', '打开会话', true)],
    createdAt: at('09:30'),
  },
  {
    ...base,
    itemId: 'B1',
    kind: 'blocker',
    priority: 'high',
    title: 'T-0017 受阻：合批窗口按消息时间还是入队时间算？',
    body: '合批窗口按消息时间还是入队时间算？用例里两种都能通过。',
    taskId: 'T-0017',
    actions: [act('answer', '回复', true), act('cancel', '取消任务')],
    createdAt: at('09:35'),
  },
  {
    ...base,
    itemId: 'R1',
    kind: 'alert',
    priority: 'high',
    title: 'T-0018 复核未过：对账完成',
    body: '- 缺少 HEAD\n\n对账完成。',
    taskId: 'T-0018',
    actions: [act('accept', '仍然接受', true), act('revise', '退回修改')],
    createdAt: at('09:50'),
  },
]

export const P2_DEMO: PanelDemo = { inbox: P2_INBOX, topics: [] }
