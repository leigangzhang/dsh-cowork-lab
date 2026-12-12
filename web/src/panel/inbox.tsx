/**
 * 收件箱（P1 起，Claude 写；P2 统一）：所有审核项只进收件箱，一行一项，原位展开一项。
 * 来源统一：主题上报（受阻、复核未过）、看门狗告警（审批挂起、疑似停滞、会话丢失、超时）、计划批准都是同一种 InboxItem。
 *
 * - 排序：priority 高的在前（urgent > high > normal > low），同级按 createdAt 早的在前，再按输入顺序。
 * - 行：类型标记 + 一行标题（超长省略）+ 任务号。整行是按钮，aria-expanded 表示展开。
 * - 同时只展开一项；再点同一行收起，点另一行切换。Esc 收起。
 * - 展开区：正文（保留换行）；条目带 sessionId 时显示「会话 <id>」；有 answer 或 revise 操作时显示一行留言输入框
 *   （answer 必须写了留言才可用，revise 可空）；操作按钮，主操作只有一个（primary）。
 * - 选了操作：该项从列表移除，onResolve(itemId, actionId, note) 交给宿主（POST /inbox/:itemId/resolve）；
 *   open_session 另外先调 onOpenSession(sessionId) 打开会话。列表下方显示「已处理 N 项」。
 */
import { useState, type KeyboardEvent, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { Chip, type ChipTone } from '../shared/ui/chip.tsx'
import { Input } from '../shared/ui/field.tsx'
import type { InboxItem, InboxKind, MessagePriority } from '../../../src/protocol/index.ts'

const KIND_LABEL: Readonly<Record<InboxKind, { readonly label: string; readonly tone: ChipTone; readonly glyph: string }>> = {
  'plan-approval': { label: '待批准', tone: 'accent', glyph: '计' },
  question: { label: '提问', tone: 'model', glyph: '问' },
  blocker: { label: '受阻', tone: 'danger', glyph: '阻' },
  conflict: { label: '冲突', tone: 'warn', glyph: '冲' },
  replan: { label: '重规划', tone: 'accent', glyph: '补' },
  'merge-high-risk': { label: '高风险合并', tone: 'warn', glyph: '合' },
  alert: { label: '告警', tone: 'warn', glyph: '看' },
  approval: { label: '权限审批', tone: 'warn', glyph: '审' },
}

function firstLine(body: string): string {
  return body.split('\n').map((s) => s.trim()).find((s) => s !== '') ?? ''
}

const PRIORITY_RANK: Readonly<Record<MessagePriority, number>> = { urgent: 0, high: 1, normal: 2, low: 3 }

/** 收件箱的排序：优先级 → 时间 → 输入顺序。 */
export function sortInbox(items: readonly InboxItem[]): InboxItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        PRIORITY_RANK[a.item.priority] - PRIORITY_RANK[b.item.priority] ||
        Date.parse(a.item.createdAt) - Date.parse(b.item.createdAt) ||
        a.index - b.index,
    )
    .map(({ item }) => item)
}

const NOTE_ACTIONS = new Set(['answer', 'revise'])

export interface InboxProps {
  readonly items: readonly InboxItem[]
  readonly onResolve?: (itemId: string, actionId: string, note: string) => void
  readonly onOpenSession?: (sessionId: string) => void
  readonly onSelectTask?: (taskId: string) => void
}

type InboxFilter = 'pending' | 'done'

export function Inbox({ items, onResolve, onOpenSession, onSelectTask }: InboxProps): ReactElement | null {
  const [open, setOpen] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [resolved, setResolved] = useState<readonly string[]>([])
  const [tab, setTab] = useState<InboxFilter>('pending')
  const visible = sortInbox(items.filter((item) => item.resolvedAt === null && !resolved.includes(item.itemId)))
  const doneItems = sortInbox(items.filter((item) => item.resolvedAt !== null || resolved.includes(item.itemId)))
  const doneCount = Math.max(resolved.length, doneItems.length)
  if (visible.length === 0 && doneCount === 0) return null

  const activeList = tab === 'done' && doneItems.length > 0 ? doneItems : visible

  const toggle = (itemId: string | null): void => {
    setOpen(itemId)
    setNote('')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const target = event.target
    const typing = target instanceof HTMLElement
      && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (event.key === 'Escape' && open !== null) {
      event.stopPropagation()
      toggle(null)
      return
    }
    if (typing || activeList.length === 0) return
    if (event.key === 'j' || event.key === 'J' || event.key === 'ArrowDown') {
      event.preventDefault()
      const idx = open === null ? -1 : activeList.findIndex((item) => item.itemId === open)
      const next = activeList[(idx + 1) % activeList.length]
      if (next !== undefined) toggle(next.itemId)
    } else if (event.key === 'k' || event.key === 'K' || event.key === 'ArrowUp') {
      event.preventDefault()
      const idx = open === null ? 0 : activeList.findIndex((item) => item.itemId === open)
      const prev = activeList[(idx - 1 + activeList.length) % activeList.length]
      if (prev !== undefined) toggle(prev.itemId)
    }
  }

  return (
    <section className="cwl-inbox" aria-label="收件箱" data-testid="inbox" onKeyDown={onKeyDown}>
      <div className="cwl-inbox-head">
        <div className="cwl-inbox-head-left">
          <h2 className="cwl-inbox-h">收件箱</h2>
          <Chip className="cwl-chip cwl-inbox-pending-chip" tone={visible.length > 0 ? 'warn' : 'neutral'}>
            待审核 <span className="cwl-inbox-count">{visible.length}</span>
          </Chip>
        </div>
        {doneItems.length > 0 ? (
          <div className="cwl-inbox-tabs" role="tablist" aria-label="收件箱分类">
            <Button
              role="tab"
              variant="ghost"
              className="cwl-btn cwl-inbox-tab"
              testId="inbox-tab-pending"
              ariaSelected={tab === 'pending'}
              onClick={() => {
                setTab('pending')
                toggle(null)
              }}
            >
              待审核 {visible.length}
            </Button>
            <Button
              role="tab"
              variant="ghost"
              className="cwl-btn cwl-inbox-tab"
              testId="inbox-tab-done"
              ariaSelected={tab === 'done'}
              onClick={() => {
                setTab('done')
                toggle(null)
              }}
            >
              已处理 {doneItems.length}
            </Button>
          </div>
        ) : null}
      </div>
      {activeList.length === 0 ? (
        <p className="cwl-inbox-empty" data-testid="inbox-empty">没有待审核条目。</p>
      ) : (
        <ul className="cwl-inbox-list">
          {activeList.map((item) => {
            const kind = KIND_LABEL[item.kind]
            const expanded = open === item.itemId
            const sessionId = item.sessionId ?? null
            const isDone = item.resolvedAt !== null || resolved.includes(item.itemId)
            const wantsNote = !isDone && item.actions.some((action) => NOTE_ACTIONS.has(action.actionId))
            const preview = firstLine(item.body)
            return (
              <li
                key={item.itemId}
                className="cwl-inbox-item"
                data-open={expanded ? 'true' : undefined}
                data-done={isDone ? 'true' : undefined}
                data-testid={`inbox-item-${item.itemId}`}
              >
                <Button
                  className="cwl-inbox-row"
                  ariaExpanded={expanded}
                  ariaControls={`cwl-inbox-body-${item.itemId}`}
                  testId={`inbox-row-${item.itemId}`}
                  onClick={() => toggle(expanded ? null : item.itemId)}
                >
                  <span className="cwl-inbox-ic" data-tone={isDone ? 'neutral' : kind.tone} aria-hidden="true">
                    {kind.glyph}
                  </span>
                  <span className="cwl-inbox-row-main">
                    <span className="cwl-inbox-row-top">
                      <span className="cwl-inbox-title">{item.title}</span>
                      <Chip className="cwl-chip" tone={isDone ? 'neutral' : kind.tone}>{kind.label}</Chip>
                      {item.taskId === null ? null : <span className="cwl-inbox-task">{item.taskId}</span>}
                    </span>
                    {!expanded && preview !== '' ? (
                      <span className="cwl-inbox-preview">{preview}</span>
                    ) : null}
                  </span>
                </Button>
                {expanded ? (
                  <div className="cwl-inbox-body" id={`cwl-inbox-body-${item.itemId}`} data-testid={`inbox-body-${item.itemId}`}>
                    <div className="cwl-inbox-text">{item.body}</div>
                    {sessionId === null ? null : (
                      <div className="cwl-inbox-meta" data-testid={`inbox-session-${item.itemId}`}>
                        会话 {sessionId}
                      </div>
                    )}
                    {wantsNote ? (
                      <Input
                        className="cwl-input cwl-inbox-note"
                        label="留言"
                        placeholder="写给主题的话"
                        value={note}
                        onValue={setNote}
                        testId={`inbox-note-${item.itemId}`}
                      />
                    ) : null}
                    <div className="cwl-inbox-actions">
                      {!isDone ? item.actions.map((action) => (
                        <Button
                          key={action.actionId}
                          className="cwl-btn"
                          variant={action.primary ? 'primary' : 'secondary'}
                          testId={`inbox-action-${item.itemId}-${action.actionId}`}
                          disabled={action.actionId === 'answer' && note.trim() === ''}
                          onClick={() => {
                            if (action.actionId === 'open_session' && sessionId !== null) onOpenSession?.(sessionId)
                            setResolved((r) => [...r, item.itemId])
                            toggle(null)
                            onResolve?.(item.itemId, action.actionId, note.trim())
                          }}
                        >
                          {action.label}
                        </Button>
                      )) : null}
                      {item.taskId !== null && onSelectTask !== undefined ? (
                        <Button
                          className="cwl-btn"
                          variant="ghost"
                          testId={`inbox-jump-task-${item.itemId}`}
                          onClick={() => onSelectTask(item.taskId!)}
                        >
                          查看任务 {item.taskId}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
      {resolved.length === 0 ? null : (
        <p className="cwl-inbox-done" role="status" data-testid="inbox-resolved">
          已处理 {resolved.length} 项
        </p>
      )}
    </section>
  )
}
