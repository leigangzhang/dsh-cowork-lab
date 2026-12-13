/**
 * 主题页右栏的收件箱：全项目唯一的审批入口（2026-12-13 用户定，计划页不再放收件箱和通知）。
 *
 * 行为按 dsh-cowork 的收件箱：一条请求一个会话串（左侧消息、卡片、处理后的右侧回复），卡片全部展开；
 * 待处理在前、新的在前；处理结果和通知按时间从新到旧排在后面；可按主题筛选。外观沿用本项目主题页。
 * 退回修改先展开输入框再提交；回复必须写内容。
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { InboxItem, IsoTime, NotificationEntry } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Input } from '../shared/ui/field.tsx'
import { actionLabel, inboxFirstLine, resolveErrorText } from './inbox.tsx'
import { formatClock } from './plan-view-data.ts'

export interface TopicSessionRef {
  readonly sessionId: string
  readonly title: string
}

export interface TopicInboxProps {
  /** 已按主题筛过的全部条目（待处理与已处理）。 */
  readonly items: readonly InboxItem[]
  readonly notifications: readonly NotificationEntry[]
  readonly filterTitle: string | null
  readonly onClearFilter: () => void
  readonly now: IsoTime
  readonly utcOffsetMinutes: number
  /** 别处点「收件箱」跳过来时要滚到的条目。 */
  readonly focus: { readonly itemId: string; readonly nonce: number } | null
  readonly sessionOf: (item: InboxItem) => TopicSessionRef | null
  readonly onOpenSession?: (sessionId: string, title: string) => void
  readonly onResolve: ((itemId: string, actionId: string, note: string) => Promise<unknown>) | null
  readonly quietLines: readonly string[]
  readonly formatElapsed: (since: IsoTime, now: IsoTime) => string
}

/** 处理结果和通知混排时用的时间。 */
type HistoryRow =
  | { readonly kind: 'done'; readonly at: IsoTime; readonly item: InboxItem }
  | { readonly kind: 'note'; readonly at: IsoTime; readonly entry: NotificationEntry }

export function TopicInbox({
  items,
  notifications,
  filterTitle,
  onClearFilter,
  now,
  utcOffsetMinutes,
  focus,
  sessionOf,
  onOpenSession,
  onResolve,
  quietLines,
  formatElapsed,
}: TopicInboxProps): ReactElement {
  const [notes, setNotes] = useState<Readonly<Record<string, string>>>({})
  const [revising, setRevising] = useState<string | null>(null)
  const [busyItemId, setBusyItemId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLElement>(null)

  const pending = items
    .filter((item) => item.resolvedAt === null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  const history: HistoryRow[] = [
    ...items
      .filter((item) => item.resolvedAt !== null && item.resolution !== undefined && item.resolution.actionId !== 'open')
      .map((item): HistoryRow => ({ kind: 'done', at: item.resolvedAt ?? item.createdAt, item })),
    ...notifications.map((entry): HistoryRow => ({ kind: 'note', at: entry.at, entry })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

  useEffect(() => {
    if (focus === null) return
    const card = rootRef.current?.querySelector(`[data-testid="topics-inbox-card-${CSS.escape(focus.itemId)}"]`)
    if (!(card instanceof HTMLElement)) return
    card.scrollIntoView({ block: 'center' })
    card.focus()
  }, [focus])

  const run = (item: InboxItem, actionId: string): void => {
    if (onResolve === null || busyItemId !== null) return
    setBusyItemId(item.itemId)
    setError(null)
    void onResolve(item.itemId, actionId, (notes[item.itemId] ?? '').trim()).then(
      () => {
        setBusyItemId(null)
        setRevising(null)
      },
      (reason: unknown) => {
        setError(resolveErrorText(reason))
        setBusyItemId(null)
      },
    )
  }

  return (
    <aside className="cwl-topics-inbox" aria-label="收件箱" data-testid="topics-inbox" ref={rootRef}>
      <div className="cwl-topics-inbox-head">
        <span className="cwl-topics-inbox-h">收件箱 · {filterTitle ?? '全部类型'}</span>
        {filterTitle !== null ? (
          <button type="button" className="cwl-topics-filter-chip" data-testid="topics-inbox-clear-filter" aria-label="清除主题筛选" onClick={onClearFilter}>
            <span data-testid="topics-inbox-filter">只看「{filterTitle}」</span> ✕
          </button>
        ) : null}
        <span className="cwl-topics-inbox-count">{pending.length} 项 · 按时间从新到旧</span>
      </div>

      {error === null ? null : <p className="cwl-inbox-error" role="alert" data-testid="topics-inbox-error">{error}</p>}
      {pending.length === 0 && history.length === 0 ? <p className="cwl-topics-inbox-empty">收件箱为空</p> : null}

      {pending.map((item) => {
        const isAlert = item.kind === 'alert'
        const isApproval = item.kind === 'approval'
        const lead = inboxFirstLine(item.body) || item.title
        const elapsed = formatElapsed(item.createdAt, now)
        const session = sessionOf(item)
        const openSessionAction = item.actions.find((action) => action.actionId === 'open_session')
        const answer = item.actions.find((action) => action.actionId === 'answer')
        const revise = item.actions.find((action) => action.actionId === 'revise')
        const note = notes[item.itemId] ?? ''
        const reviseOpen = revising === item.itemId
        const buttons = [
          ...item.actions.filter((action) => action.actionId !== 'open_session' && !action.primary),
          ...item.actions.filter((action) => action.actionId !== 'open_session' && action.primary),
        ]
        return (
          <div className="cwl-topics-thread" key={item.itemId}>
            <div className="cwl-topics-lead">
              <span className="cwl-topics-av" data-tone={isAlert ? 'warn' : undefined} aria-hidden="true">{isAlert ? '看' : '题'}</span>
              <span>{lead}</span>
            </div>
            <div className="cwl-topics-card" tabIndex={-1} data-testid={`topics-inbox-card-${item.itemId}`}>
              <div className="cwl-topics-card-head">
                <span className="cwl-topics-card-title">{item.title}</span>
                <span className="cwl-topics-card-meta" data-tone={isApproval || isAlert ? 'warn' : undefined}>
                  {elapsed === '—' ? '' : `${isApproval ? '挂起 ' : ''}${elapsed}`}
                </span>
              </div>
              {item.approval?.command !== undefined && item.approval.command !== null ? (
                <code className="cwl-topics-card-code" data-testid={`topics-inbox-approval-${item.itemId}`}>{item.approval.command}</code>
              ) : item.body !== '' && item.body !== lead ? (
                <div className="cwl-topics-card-body">{item.body}</div>
              ) : null}
              {answer !== undefined || reviseOpen ? (
                <Input
                  className="cwl-input cwl-topics-note"
                  label={reviseOpen ? '修改要求' : '回复内容'}
                  placeholder={reviseOpen ? '写下修改要求（可不写）' : '写给主题的话'}
                  value={note}
                  onValue={(value) => setNotes((current) => ({ ...current, [item.itemId]: value }))}
                  testId={`topics-inbox-note-${item.itemId}`}
                />
              ) : null}
              <div className="cwl-topics-card-acts">
                {session !== null || openSessionAction !== undefined ? (
                  <button
                    type="button"
                    className="cwl-topics-link"
                    data-testid={`topics-inbox-open-${item.itemId}`}
                    disabled={busyItemId !== null}
                    onClick={() => {
                      if (session !== null) onOpenSession?.(session.sessionId, session.title)
                      if (openSessionAction !== undefined) run(item, openSessionAction.actionId)
                    }}
                  >
                    {openSessionAction?.label ?? '打开会话'}
                  </button>
                ) : null}
                <span className="cwl-topics-act-spacer" />
                {reviseOpen && revise !== undefined ? (
                  <>
                    <Button variant="ghost" className="cwl-topics-act-secondary" testId={`topics-inbox-revise-cancel-${item.itemId}`} onClick={() => setRevising(null)}>
                      取消
                    </Button>
                    <Button variant="primary" className="cwl-topics-act-primary" testId={`topics-inbox-action-${item.itemId}-revise`} disabled={busyItemId !== null} onClick={() => run(item, 'revise')}>
                      提交
                    </Button>
                  </>
                ) : buttons.map((action) => (
                  <Button
                    key={action.actionId}
                    variant={action.primary ? 'primary' : 'secondary'}
                    className={action.primary ? 'cwl-topics-act-primary' : 'cwl-topics-act-secondary'}
                    testId={`topics-inbox-action-${item.itemId}-${action.actionId}`}
                    disabled={busyItemId !== null || (action.actionId === 'answer' && note.trim() === '')}
                    onClick={() => {
                      if (action.actionId === 'revise') setRevising(item.itemId)
                      else run(item, action.actionId)
                    }}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )
      })}

      {history.map((row) => {
        if (row.kind === 'note') {
          return (
            <p className="cwl-topics-notice" key={`note-${row.entry.seq}`} data-testid={`topics-inbox-notification-${row.entry.seq}`}>
              {row.entry.text} · {formatClock(row.at, utcOffsetMinutes)}
            </p>
          )
        }
        const resolution = row.item.resolution!
        const reply = resolution.note !== null ? resolution.note : actionLabel(row.item, resolution)
        return (
          <div className="cwl-topics-thread" key={`done-${row.item.itemId}`} data-testid={`topics-inbox-done-${row.item.itemId}`}>
            <div className="cwl-topics-lead">
              <span className="cwl-topics-av" aria-hidden="true">题</span>
              <span>{inboxFirstLine(row.item.body) || row.item.title}</span>
            </div>
            <div className="cwl-topics-reply-row">
              <span className="cwl-topics-reply-bubble" data-testid={`topics-inbox-resolution-${row.item.itemId}`}>
                ✓ {actionLabel(row.item, resolution)}{reply === actionLabel(row.item, resolution) ? '' : `：${reply}`} · {formatClock(row.at, utcOffsetMinutes)}
              </span>
            </div>
          </div>
        )
      })}

      {quietLines.length > 0 ? (
        <div className="cwl-topics-quiet">
          {quietLines.map((line) => <span key={line}>{line}</span>)}
        </div>
      ) : null}
    </aside>
  )
}
