/**
 * 演示数据（?demo=p1）：ee194f02 场景跑到第 3 阶段时的面板快照片段。原型用，可丢弃。
 * 收件箱只放需要人决定的事项；主题行带当前任务号（P1 界面）。
 */
import type { InboxItem } from '../../../src/protocol/index.ts'

export interface DemoTopicRow {
  readonly topicId: string
  readonly title: string
  /** 当前在做的任务号；空闲为 null。 */
  readonly taskId: string | null
  readonly taskTitle: string | null
  readonly state: 'running' | 'idle' | 'blocked'
  /** 上下文用量（k token）。 */
  readonly contextK: number
}

export interface PanelDemo {
  readonly inbox: readonly InboxItem[]
  readonly topics: readonly DemoTopicRow[]
}

const AT = '2026-12-04T12:15:00.000Z'

export const P1_DEMO: PanelDemo = {
  inbox: [
    {
      itemId: 'I1',
      kind: 'blocker',
      priority: 'high',
      title: 'S3 受阻：等待 danger-full-access 审批，端到端测试需要访问本机浏览器',
      body: '等待 danger-full-access 审批，端到端测试需要访问本机浏览器。\n\n会话已停在审批弹窗上 72 分钟；排队消息解不开审批，请到会话里批准或拒绝。',
      planId: 'plan-w5',
      taskId: 'S3',
      msgId: 'M7',
      actions: [
        { actionId: 'answer', label: '回复', primary: true },
        { actionId: 'cancel', label: '取消任务', primary: false },
      ],
      createdAt: AT,
      resolvedAt: null,
    },
    {
      itemId: 'I2',
      kind: 'alert',
      priority: 'high',
      title: 'S2 复核未过：阶段 2 完成，PR 已合并',
      body: '- 越界改动：docs/plan.md\n- 命令失败：npm run e2e（1）\n\n阶段 2 完成，PR 已合并。',
      planId: 'plan-w5',
      taskId: 'S2',
      msgId: 'M5',
      actions: [
        { actionId: 'accept', label: '仍然接受', primary: true },
        { actionId: 'revise', label: '退回修改', primary: false },
      ],
      createdAt: AT,
      resolvedAt: null,
    },
    {
      itemId: 'I3',
      kind: 'plan-approval',
      priority: 'normal',
      title: '批准计划「R2 第六波」：1 个 Feature、4 个任务',
      body: '导入自 prompt-r2-w6.md。1 条提醒：S4 是高敏感任务，需要人工门。',
      planId: 'plan-w6',
      taskId: null,
      msgId: null,
      actions: [
        { actionId: 'approve', label: '批准并开始', primary: true },
        { actionId: 'open', label: '查看计划', primary: false },
      ],
      createdAt: AT,
      resolvedAt: null,
    },
  ],
  topics: [
    { topicId: 'topic-1', title: 'R2 第五波', taskId: 'S3', taskTitle: '阶段 3', state: 'blocked', contextK: 412 },
    { topicId: 'topic-2', title: '首页改版调研', taskId: null, taskTitle: null, state: 'idle', contextK: 96 },
  ],
}
