/**
 * 主题列表（P1）：一行一个主题，列出标题、当前任务号与任务标题（空闲时显示「空闲」）、
 * 状态标记与上下文用量。演示数据来自 `?demo=p1`（web/src/panel/demo.ts），没有时面板保持空状态。
 *
 * 只拼共享控件；外观由 kit-styles.ts 的 `cwl-topic-*` 类决定。
 */
import type { ReactElement } from 'react'
import { Chip, type ChipTone } from '../shared/ui/chip.tsx'
import type { DemoTopicRow } from './demo.ts'

const STATE_MARK: Readonly<Record<DemoTopicRow['state'], { readonly label: string; readonly tone: ChipTone }>> = {
  running: { label: '运行中', tone: 'ok' },
  idle: { label: '空闲', tone: 'neutral' },
  blocked: { label: '受阻', tone: 'danger' },
}

/** 当前任务号与标题；空闲时只写「空闲」。 */
function taskText(row: DemoTopicRow): string {
  if (row.taskId === null) return '空闲'
  return row.taskTitle === null ? row.taskId : `${row.taskId} ${row.taskTitle}`
}

export interface TopicListProps {
  readonly items: readonly DemoTopicRow[]
}

export function TopicList({ items }: TopicListProps): ReactElement {
  return (
    <section className="cwl-topics" aria-label="主题" data-testid="topic-list">
      <h2 className="cwl-topics-h">
        主题 <span className="cwl-topics-count">{items.length}</span>
      </h2>
      <ul className="cwl-topic-list">
        {items.map((row) => {
          const state = STATE_MARK[row.state]
          return (
            <li key={row.topicId} className="cwl-topic-row" data-testid={`topic-row-${row.topicId}`}>
              <span className="cwl-topic-title" title={row.title}>{row.title}</span>
              <span className="cwl-topic-task" data-testid={`topic-task-${row.topicId}`}>{taskText(row)}</span>
              <Chip className="cwl-chip" tone={state.tone} testId={`topic-state-${row.topicId}`}>{state.label}</Chip>
              <span className="cwl-topic-context" data-testid={`topic-context-${row.topicId}`}>{row.contextK}k</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
