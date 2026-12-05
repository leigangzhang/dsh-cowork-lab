/**
 * 收件箱（P1，Claude 写）：所有审核项只进收件箱，一行一项，原位展开一项。
 *
 * - 行：类型标记 + 一行标题（超长省略）+ 任务号。整行是按钮，aria-expanded 表示展开。
 * - 同时只展开一项；再点同一行收起，点另一行切换。Esc 收起。
 * - 展开区：正文（保留换行）+ 操作按钮，主操作只有一个（primary）。
 * - 选了操作：该项从列表移除，onResolve 回调交给宿主（原型里只记日志），列表下方显示「已处理 N 项」。
 */
import { useState, type KeyboardEvent, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { Chip, type ChipTone } from '../shared/ui/chip.tsx'
import type { InboxItem, InboxKind } from '../../../src/protocol/index.ts'

const KIND_LABEL: Readonly<Record<InboxKind, { readonly label: string; readonly tone: ChipTone }>> = {
  'plan-approval': { label: '待批准', tone: 'accent' },
  question: { label: '提问', tone: 'model' },
  blocker: { label: '受阻', tone: 'danger' },
  conflict: { label: '冲突', tone: 'warn' },
  replan: { label: '重规划', tone: 'model' },
  'merge-high-risk': { label: '高风险合并', tone: 'warn' },
  alert: { label: '复核', tone: 'warn' },
}

export interface InboxProps {
  readonly items: readonly InboxItem[]
  readonly onResolve?: (itemId: string, actionId: string) => void
}

export function Inbox({ items, onResolve }: InboxProps): ReactElement | null {
  const [open, setOpen] = useState<string | null>(null)
  const [resolved, setResolved] = useState<readonly string[]>([])
  const visible = items.filter((item) => item.resolvedAt === null && !resolved.includes(item.itemId))
  if (visible.length === 0 && resolved.length === 0) return null

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape' && open !== null) {
      event.stopPropagation()
      setOpen(null)
    }
  }

  return (
    <section className="cwl-inbox" aria-label="收件箱" data-testid="inbox" onKeyDown={onKeyDown}>
      <h2 className="cwl-inbox-h">
        收件箱 <span className="cwl-inbox-count">{visible.length}</span>
      </h2>
      <ul className="cwl-inbox-list">
        {visible.map((item) => {
          const kind = KIND_LABEL[item.kind]
          const expanded = open === item.itemId
          return (
            <li key={item.itemId} className="cwl-inbox-item" data-open={expanded ? 'true' : undefined} data-testid={`inbox-item-${item.itemId}`}>
              <Button
                className="cwl-inbox-row"
                ariaExpanded={expanded}
                ariaControls={`cwl-inbox-body-${item.itemId}`}
                testId={`inbox-row-${item.itemId}`}
                onClick={() => setOpen(expanded ? null : item.itemId)}
              >
                <Chip className="cwl-chip" tone={kind.tone}>{kind.label}</Chip>
                <span className="cwl-inbox-title">{item.title}</span>
                {item.taskId === null ? null : <span className="cwl-inbox-task">{item.taskId}</span>}
              </Button>
              {expanded ? (
                <div className="cwl-inbox-body" id={`cwl-inbox-body-${item.itemId}`} data-testid={`inbox-body-${item.itemId}`}>
                  <div className="cwl-inbox-text">{item.body}</div>
                  <div className="cwl-inbox-actions">
                    {item.actions.map((action) => (
                      <Button
                        key={action.actionId}
                        className="cwl-btn"
                        variant={action.primary ? 'primary' : 'secondary'}
                        testId={`inbox-action-${item.itemId}-${action.actionId}`}
                        onClick={() => {
                          setResolved((r) => [...r, item.itemId])
                          setOpen(null)
                          onResolve?.(item.itemId, action.actionId)
                        }}
                      >
                        {action.label}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      {resolved.length === 0 ? null : (
        <p className="cwl-inbox-done" role="status" data-testid="inbox-resolved">
          已处理 {resolved.length} 项
        </p>
      )}
    </section>
  )
}
