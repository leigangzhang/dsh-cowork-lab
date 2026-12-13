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

  const handleNote = (itemId: string, value: string): void => {
    setNotes((current) => ({ ...current, [itemId]: value }))
  }
  const handleStartRevise = (itemId: string): void => setRevising(itemId)
  const handleCancelRevise = (): void => setRevising(null)

  return (
    <aside className="cwl-topics-inbox" aria-label="收件箱" data-testid="topics-inbox" ref={rootRef}>
      <InboxHead filterTitle={filterTitle} pendingCount={pending.length} onClearFilter={onClearFilter} />
      <InboxFeed
        data={{
          pending,
          history,
          error,
          notes,
          revising,
          busy: busyItemId !== null,
          now,
          utcOffsetMinutes,
          quietLines,
        }}
        actions={{
          sessionOf,
          onOpenSession,
          onRun: run,
          onNote: handleNote,
          onStartRevise: handleStartRevise,
          onCancelRevise: handleCancelRevise,
          formatElapsed,
        }}
      />
    </aside>
  )
}

function InboxHead({ filterTitle, pendingCount, onClearFilter }: {
  readonly filterTitle: string | null
  readonly pendingCount: number
  readonly onClearFilter: () => void
}): ReactElement {
  return (
    <div className="cwl-topics-inbox-head">
      <span className="cwl-topics-inbox-h">收件箱 · {filterTitle ?? '全部类型'}</span>
      {filterTitle !== null ? (
        <button type="button" className="cwl-topics-filter-chip" data-testid="topics-inbox-clear-filter" aria-label="清除主题筛选" onClick={onClearFilter}>
          <span data-testid="topics-inbox-filter">只看「{filterTitle}」</span> ✕
        </button>
      ) : null}
      <span className="cwl-topics-inbox-count">{pendingCount} 项 · 按时间从新到旧</span>
    </div>
  )
}

interface InboxFeedData {
  readonly pending: readonly InboxItem[]
  readonly history: readonly HistoryRow[]
  readonly error: string | null
  readonly notes: Readonly<Record<string, string>>
  readonly revising: string | null
  readonly busy: boolean
  readonly now: IsoTime
  readonly utcOffsetMinutes: number
  readonly quietLines: readonly string[]
}

interface InboxFeedActions {
  readonly sessionOf: (item: InboxItem) => TopicSessionRef | null
  readonly onOpenSession?: (sessionId: string, title: string) => void
  readonly onRun: (item: InboxItem, actionId: string) => void
  readonly onNote: (itemId: string, value: string) => void
  readonly onStartRevise: (itemId: string) => void
  readonly onCancelRevise: () => void
  readonly formatElapsed: (since: IsoTime, now: IsoTime) => string
}

function historyKey(row: HistoryRow): string {
  return row.kind === 'note' ? `note-${row.entry.seq}` : `done-${row.item.itemId}`
}

function InboxFeed({ data, actions }: {
  readonly data: InboxFeedData
  readonly actions: InboxFeedActions
}): ReactElement {
  return (
    <>
      {data.error === null ? null : <p className="cwl-inbox-error" role="alert" data-testid="topics-inbox-error">{data.error}</p>}
      {data.pending.length === 0 && data.history.length === 0 ? <p className="cwl-topics-inbox-empty">收件箱为空</p> : null}

      {data.pending.map((item) => (
        <PendingThread
          key={item.itemId}
          item={item}
          ui={{
            note: data.notes[item.itemId] ?? '',
            revisingOpen: data.revising === item.itemId,
            busy: data.busy,
            now: data.now,
            session: actions.sessionOf(item),
            formatElapsed: actions.formatElapsed,
          }}
          handlers={{
            onNote: actions.onNote,
            onOpenSession: actions.onOpenSession,
            onRun: actions.onRun,
            onStartRevise: actions.onStartRevise,
            onCancelRevise: actions.onCancelRevise,
          }}
        />
      ))}

      {data.history.map((row) => (
        <HistoryRowView key={historyKey(row)} row={row} utcOffsetMinutes={data.utcOffsetMinutes} />
      ))}

      {data.quietLines.length > 0 ? (
        <div className="cwl-topics-quiet">
          {data.quietLines.map((line) => <span key={line}>{line}</span>)}
        </div>
      ) : null}
    </>
  )
}

interface PendingThreadUi {
  readonly note: string
  readonly revisingOpen: boolean
  readonly busy: boolean
  readonly now: IsoTime
  readonly session: TopicSessionRef | null
  readonly formatElapsed: (since: IsoTime, now: IsoTime) => string
}

interface PendingThreadHandlers {
  readonly onNote: (itemId: string, value: string) => void
  readonly onOpenSession?: (sessionId: string, title: string) => void
  readonly onRun: (item: InboxItem, actionId: string) => void
  readonly onStartRevise: (itemId: string) => void
  readonly onCancelRevise: () => void
}

function PendingCardHead({ item, isAlert, isApproval, elapsed }: {
  readonly item: InboxItem
  readonly isAlert: boolean
  readonly isApproval: boolean
  readonly elapsed: string
}): ReactElement {
  return (
    <div className="cwl-topics-card-head">
      <span className="cwl-topics-card-title">{item.title}</span>
      <span className="cwl-topics-card-meta" data-tone={isApproval || isAlert ? 'warn' : undefined}>
        {elapsed === '—' ? '' : `${isApproval ? '挂起 ' : ''}${elapsed}`}
      </span>
    </div>
  )
}

type InboxActionView = InboxItem['actions'][number]

interface PendingActionsData {
  readonly item: InboxItem
  readonly note: string
  readonly busy: boolean
  readonly session: TopicSessionRef | null
  readonly openSessionAction: InboxActionView | undefined
  readonly revisingOpen: boolean
  readonly revise: InboxActionView | undefined
  readonly buttons: readonly InboxActionView[]
}

function PendingActions({ data, handlers }: {
  readonly data: PendingActionsData
  readonly handlers: PendingThreadHandlers
}): ReactElement {
  return (
    <div className="cwl-topics-card-acts">
      {data.session !== null || data.openSessionAction !== undefined ? (
        <button
          type="button"
          className="cwl-topics-link"
          data-testid={`topics-inbox-open-${data.item.itemId}`}
          disabled={data.busy}
          onClick={() => {
            if (data.session !== null) handlers.onOpenSession?.(data.session.sessionId, data.session.title)
            if (data.openSessionAction !== undefined) handlers.onRun(data.item, data.openSessionAction.actionId)
          }}
        >
          {data.openSessionAction?.label ?? '打开会话'}
        </button>
      ) : null}
      <span className="cwl-topics-act-spacer" />
      {data.revisingOpen && data.revise !== undefined ? (
        <>
          <Button variant="ghost" className="cwl-topics-act-secondary" testId={`topics-inbox-revise-cancel-${data.item.itemId}`} onClick={handlers.onCancelRevise}>
            取消
          </Button>
          <Button variant="primary" className="cwl-topics-act-primary" testId={`topics-inbox-action-${data.item.itemId}-revise`} disabled={data.busy} onClick={() => handlers.onRun(data.item, 'revise')}>
            提交
          </Button>
        </>
      ) : data.buttons.map((action) => (
        <Button
          key={action.actionId}
          variant={action.primary ? 'primary' : 'secondary'}
          className={action.primary ? 'cwl-topics-act-primary' : 'cwl-topics-act-secondary'}
          testId={`topics-inbox-action-${data.item.itemId}-${action.actionId}`}
          disabled={data.busy || (action.actionId === 'answer' && data.note.trim() === '')}
          onClick={() => {
            if (action.actionId === 'revise') handlers.onStartRevise(data.item.itemId)
            else handlers.onRun(data.item, action.actionId)
          }}
        >
          {action.label}
        </Button>
      ))}
    </div>
  )
}

function PendingThread({ item, ui, handlers }: {
  readonly item: InboxItem
  readonly ui: PendingThreadUi
  readonly handlers: PendingThreadHandlers
}): ReactElement {
  const isAlert = item.kind === 'alert'
  const isApproval = item.kind === 'approval'
  const lead = inboxFirstLine(item.body) || item.title
  const elapsed = ui.formatElapsed(item.createdAt, ui.now)
  const openSessionAction = item.actions.find((action) => action.actionId === 'open_session')
  const answer = item.actions.find((action) => action.actionId === 'answer')
  const revise = item.actions.find((action) => action.actionId === 'revise')
  const buttons = [
    ...item.actions.filter((action) => action.actionId !== 'open_session' && !action.primary),
    ...item.actions.filter((action) => action.actionId !== 'open_session' && action.primary),
  ]
  return (
    <div className="cwl-topics-thread">
      <div className="cwl-topics-lead">
        <span className="cwl-topics-av" data-tone={isAlert ? 'warn' : undefined} aria-hidden="true">{isAlert ? '看' : '题'}</span>
        <span>{lead}</span>
      </div>
      <div className="cwl-topics-card" tabIndex={-1} data-testid={`topics-inbox-card-${item.itemId}`}>
        <PendingCardHead item={item} isAlert={isAlert} isApproval={isApproval} elapsed={elapsed} />
        {item.approval?.command !== undefined && item.approval.command !== null ? (
          <code className="cwl-topics-card-code" data-testid={`topics-inbox-approval-${item.itemId}`}>{item.approval.command}</code>
        ) : item.body !== '' && item.body !== lead ? (
          <div className="cwl-topics-card-body">{item.body}</div>
        ) : null}
        {answer !== undefined || ui.revisingOpen ? (
          <Input
            className="cwl-input cwl-topics-note"
            label={ui.revisingOpen ? '修改要求' : '回复内容'}
            placeholder={ui.revisingOpen ? '写下修改要求（可不写）' : '写给主题的话'}
            value={ui.note}
            onValue={(value) => handlers.onNote(item.itemId, value)}
            testId={`topics-inbox-note-${item.itemId}`}
          />
        ) : null}
        <PendingActions
          data={{
            item,
            note: ui.note,
            busy: ui.busy,
            session: ui.session,
            openSessionAction,
            revisingOpen: ui.revisingOpen,
            revise,
            buttons,
          }}
          handlers={handlers}
        />
      </div>
    </div>
  )
}

function HistoryRowView({ row, utcOffsetMinutes }: {
  readonly row: HistoryRow
  readonly utcOffsetMinutes: number
}): ReactElement {
  if (row.kind === 'note') {
    return (
      <p className="cwl-topics-notice" data-testid={`topics-inbox-notification-${row.entry.seq}`}>
        {row.entry.text} · {formatClock(row.at, utcOffsetMinutes)}
      </p>
    )
  }
  const resolution = row.item.resolution!
  const reply = resolution.note !== null ? resolution.note : actionLabel(row.item, resolution)
  return (
    <div className="cwl-topics-thread" data-testid={`topics-inbox-done-${row.item.itemId}`}>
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
}
