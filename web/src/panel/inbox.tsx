/**
 * 收件箱（P1 起，Claude 写；P2 统一；1.10.0 审批与处理结果）：所有审核项只进收件箱，一行一项，原位展开一项。
 * 来源统一：主题上报（受阻、复核未过）、看门狗告警（审批挂起、疑似停滞、会话丢失、超时）、计划批准都是同一种 InboxItem。
 *
 * - 排序：priority 高的在前（urgent > high > normal > low），同级按 createdAt 早的在前，再按输入顺序。
 * - 行：图标 + 一行标题（超长省略）+ 相对时间 + 摘要。类型名和任务号只给读屏（视觉上由图标表达）。
 * - 同时只展开一项；再点同一行收起，点另一行切换。Esc 收起。
 *   J / K（或方向键）移动当前行，Enter 展开；A 批准、R 退回只在当前行有对应操作时生效。
 * - 展开区：正文（保留换行）；条目带 sessionId 时显示「会话 <id>」；有 answer 或 revise 操作时显示一行留言输入框
 *   （answer 必须写了留言才可用，revise 可空）；操作按钮，主操作只有一个（primary）。
 * - 选了操作：该项从列表移除，onResolve(itemId, actionId, note) 交给宿主（POST /inbox/:itemId/resolve）；
 *   open_session 另外先调 onOpenSession(sessionId) 打开会话。列表下方显示「已处理 N 项」。
 * - 1.10.0：kind = approval 的条目带 approval，操作是允许一次 / 拒绝 / 打开会话；宿主说请求已不在挂起中
 *   （approval_gone）时条目保持打开，并在列表上方给出看得见的提示。已处理条目显示 resolution（选了什么、写了什么）。
 * - 通知标签来自 NotificationsView（GET /notifications）：只读，不提供操作。
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { Input } from '../shared/ui/field.tsx'
import { InboxResolveError } from '../../../src/core/index.ts'
import type {
  InboxItem,
  InboxKind,
  InboxResolution,
  IsoTime,
  MessagePriority,
  NotificationEntry,
  NotificationsView,
} from '../../../src/protocol/index.ts'

const KIND_LABEL: Readonly<Record<InboxKind, { readonly label: string; readonly tone: 'neutral' | 'accent' | 'danger' | 'warn' | 'model'; readonly glyph: string }>> = {
  'plan-approval': { label: '待批准', tone: 'accent', glyph: '计' },
  question: { label: '提问', tone: 'model', glyph: '问' },
  blocker: { label: '受阻', tone: 'danger', glyph: '阻' },
  conflict: { label: '冲突', tone: 'danger', glyph: '冲' },
  replan: { label: '重规划', tone: 'accent', glyph: '补' },
  'merge-high-risk': { label: '高风险合并', tone: 'neutral', glyph: '合' },
  alert: { label: '告警', tone: 'warn', glyph: '看' },
  approval: { label: '权限审批', tone: 'warn', glyph: '权' },
}

/** 收件箱里没有操作按钮的旧 resolution（演示数据的历史条目）也能显示成人话。 */
const ACTION_LABEL: Readonly<Record<string, string>> = {
  open: '查看',
  open_session: '打开会话',
  approve: '批准',
  reject: '拒绝',
  allow_once: '允许一次',
  apply_patch: '批准补丁',
  reject_patch: '驳回补丁',
  answer: '回复',
  cancel: '取消任务',
  requeue: '重新派发',
  accept: '仍然接受',
  revise: '退回修改',
}

/** 当前行按 A / R 时找的操作；只挑条目真的带了的那个。 */
const APPROVE_ACTIONS = ['approve', 'allow_once', 'apply_patch'] as const
const RETURN_ACTIONS = ['revise', 'reject', 'reject_patch'] as const

export function inboxFirstLine(body: string): string {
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

/** 「刚刚 / N 分钟 / N 小时 / N 天」；设计稿不带「前」。 */
export function relativeTime(at: IsoTime, now: IsoTime): string {
  const minutes = Math.max(0, Math.floor((Date.parse(now) - Date.parse(at)) / 60_000))
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时`
  return `${Math.floor(hours / 24)} 天`
}

export function actionLabel(item: InboxItem, resolution: InboxResolution): string {
  const action = item.actions.find((candidate) => candidate.actionId === resolution.actionId)
  return action?.label ?? ACTION_LABEL[resolution.actionId] ?? resolution.actionId
}

export function resolveErrorText(error: unknown): string {
  if (error instanceof InboxResolveError) {
    if (error.code === 'approval_gone') return '审批请求已不在挂起中，请打开会话重新发起。'
    return error.message
  }
  return '操作没有完成，请重试。'
}

export interface InboxProps {
  readonly items: readonly InboxItem[]
  readonly onResolve?: (itemId: string, actionId: string, note: string) => void | Promise<void>
  readonly onOpenSession?: (sessionId: string) => void
  readonly onSelectTask?: (taskId: string) => void
  /** 视图的「现在」（核心时钟），相对时间用它算；没有时不显示时间列。 */
  readonly now?: IsoTime
  /** 通知标签的数据源；没有时不出通知标签。 */
  readonly notifications?: NotificationsView
}

type InboxFilter = 'pending' | 'notifications' | 'done'

/** 运行总览窄收件箱的图标（Main 画板）：补丁 / 冲突 / 审批 / 告警用图形，不再用汉字缩写。 */
function CompactInboxIcon({ kind }: { readonly kind: InboxKind }): ReactElement {
  if (kind === 'replan' || kind === 'plan-approval') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="12" r="2.5" /><circle cx="6" cy="18" r="2.5" />
        <path d="M8.5 6.5l7 4.5M8.5 17.5l7-4.5" />
      </svg>
    )
  }
  if (kind === 'conflict') return <span className="cwl-inbox-ic-letter">H</span>
  if (kind === 'approval') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </svg>
    )
  }
  if (kind === 'alert') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="8" /><path d="M12 8v5M12 16v.5" />
      </svg>
    )
  }
  return <span>{KIND_LABEL[kind].glyph}</span>
}

export function Inbox({ items, onResolve, onOpenSession, onSelectTask, now, notifications }: InboxProps): ReactElement | null {
  const [open, setOpen] = useState<string | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [resolved, setResolved] = useState<Readonly<Record<string, InboxResolution>>>({})
  const [tab, setTab] = useState<InboxFilter>('pending')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // 运行总览的窄收件箱（Main 画板，约 276px）：标题 + 计数 + 全部，首项展开；全部可拉出分类标签。
  const sectionRef = useRef<HTMLElement | null>(null)
  const [width, setWidth] = useState(0)
  const [wideControls, setWideControls] = useState(false)
  const autoOpenedRef = useRef(false)
  useEffect(() => {
    const element = sectionRef.current
    if (element === null) return undefined
    const measure = (): void => setWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const compact = width > 0 && width <= 320
  const visible = sortInbox(items.filter((item) => item.resolvedAt === null && resolved[item.itemId] === undefined))
  const doneItems = sortInbox(items.filter((item) => item.resolvedAt !== null || resolved[item.itemId] !== undefined))
  const localDone = Object.keys(resolved).length
  if (visible.length === 0 && doneItems.length === 0 && (notifications?.entries.length ?? 0) === 0) return null

  const activeList = tab === 'done' ? doneItems : visible
  const lead = activeList.find((item) => item.itemId === (cursor ?? open)) ?? activeList[0] ?? null
  // 紧凑模式默认展开第一项（Main 画板的补丁卡片）；用户收起后不再自动打开。
  useEffect(() => {
    if (!compact || autoOpenedRef.current || tab !== 'pending') return
    autoOpenedRef.current = true
    const first = visible[0]
    if (first !== undefined) setOpen(first.itemId)
  }, [compact, tab, visible])

  const reset = (): void => {
    setOpen(null)
    setNote('')
    setError(null)
  }
  const toggle = (itemId: string | null): void => {
    setOpen(itemId)
    setCursor(itemId)
    setNote('')
    setError(null)
  }

  const runAction = (item: InboxItem, actionId: string): void => {
    const action = item.actions.find((candidate) => candidate.actionId === actionId)
    if (action === undefined || busy !== null) return
    if (action.actionId === 'answer' && note.trim() === '') return
    if (action.actionId === 'open_session' && item.sessionId !== null && item.sessionId !== undefined) {
      onOpenSession?.(item.sessionId)
    }
    const value = note.trim()
    const record = (): void => {
      setResolved((current) => ({ ...current, [item.itemId]: { actionId, note: value === '' ? null : value } }))
      toggle(null)
    }
    if (onResolve === undefined) {
      record()
      return
    }
    setBusy(item.itemId)
    void Promise.resolve(onResolve(item.itemId, actionId, value)).then(
      () => {
        record()
        setError(null)
        setBusy(null)
      },
      (reason: unknown) => {
        // 条目留在列表里；审批被宿主撤掉时给看得见的提示。
        setError(resolveErrorText(reason))
        setBusy(null)
      },
    )
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const target = event.target
    const typing = target instanceof HTMLElement
      && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (event.key === 'Escape' && (open !== null || error !== null)) {
      event.stopPropagation()
      reset()
      return
    }
    if (typing) return
    if (activeList.length === 0) return
    if (event.key === 'j' || event.key === 'J' || event.key === 'ArrowDown') {
      event.preventDefault()
      const index = lead === null ? -1 : activeList.findIndex((item) => item.itemId === lead.itemId)
      const next = activeList[(index + 1) % activeList.length]
      if (next !== undefined) setCursor(next.itemId)
      return
    }
    if (event.key === 'k' || event.key === 'K' || event.key === 'ArrowUp') {
      event.preventDefault()
      const index = lead === null ? 0 : activeList.findIndex((item) => item.itemId === lead.itemId)
      const previous = activeList[(index - 1 + activeList.length) % activeList.length]
      if (previous !== undefined) setCursor(previous.itemId)
      return
    }
    const onButton = target instanceof HTMLElement && target.closest('button') !== null
    if (event.key === 'Enter' && !onButton && lead !== null) {
      event.preventDefault()
      toggle(open === lead.itemId ? null : lead.itemId)
      return
    }
    if (lead === null) return
    const key = event.key.toLowerCase()
    if (key === 'a' || key === 'r') {
      const candidates = key === 'a' ? APPROVE_ACTIONS : RETURN_ACTIONS
      const action = candidates.map((actionId) => lead.actions.find((candidate) => candidate.actionId === actionId)).find((candidate) => candidate !== undefined)
      if (action === undefined) return
      event.preventDefault()
      runAction(lead, action.actionId)
    }
  }

  const showDone = (item: InboxItem): InboxResolution | undefined => item.resolution ?? resolved[item.itemId]

  return (
    <section
      className="cwl-inbox"
      aria-label="收件箱列表"
      data-testid="inbox"
      data-compact={compact ? 'true' : undefined}
      tabIndex={0}
      onKeyDown={onKeyDown}
      ref={sectionRef}
    >
      {compact && !wideControls ? (
        <div className="cwl-inbox-head">
          <span className="cwl-inbox-heading">收件箱</span>
          <span className="cwl-inbox-count">待审核 {visible.length}</span>
          <button
            type="button"
            className="cwl-inbox-all"
            data-testid="inbox-show-all"
            onClick={() => setWideControls(true)}
          >
            全部
          </button>
        </div>
      ) : (
      <div className="cwl-inbox-tabs" role="tablist" aria-label="收件箱分类">
        <Button
          role="tab"
          variant="ghost"
          className="cwl-btn cwl-inbox-tab"
          testId="inbox-tab-pending"
          ariaSelected={tab === 'pending'}
          onClick={() => {
            setTab('pending')
            reset()
            setCursor(null)
          }}
        >
          待审核 {visible.length}
        </Button>
        {notifications === undefined ? null : (
          <Button
            role="tab"
            variant="ghost"
            className="cwl-btn cwl-inbox-tab"
            testId="inbox-tab-notifications"
            ariaSelected={tab === 'notifications'}
            onClick={() => {
              setTab('notifications')
              reset()
              setCursor(null)
            }}
          >
            通知 {notifications.unread}
          </Button>
        )}
        <Button
          role="tab"
          variant="ghost"
          className="cwl-btn cwl-inbox-tab"
          testId="inbox-tab-done"
          ariaSelected={tab === 'done'}
          onClick={() => {
            setTab('done')
            reset()
            setCursor(null)
          }}
        >
          已处理
        </Button>
        {compact ? (
          <button type="button" className="cwl-inbox-collapse" data-testid="inbox-collapse" onClick={() => setWideControls(false)}>
            收起
          </button>
        ) : null}
      </div>
      )}
      {error === null ? null : (
        <p className="cwl-inbox-error" role="alert" data-testid="inbox-error">{error}</p>
      )}
      {tab === 'notifications' ? (
        notifications === undefined || notifications.entries.length === 0 ? (
          <p className="cwl-inbox-empty" data-testid="inbox-empty">没有新通知。</p>
        ) : (
          <ul className="cwl-inbox-list cwl-inbox-notifications">
            {notifications.entries.map((entry: NotificationEntry) => (
              <li className="cwl-inbox-item" data-testid={`inbox-notification-${entry.seq}`} key={entry.seq}>
                <div className="cwl-inbox-notif-row">
                  <span className="cwl-inbox-notif-dot" data-kind={entry.kind} data-unread={entry.unread ? 'true' : undefined} aria-hidden="true" />
                  <span className="cwl-inbox-notif-text">{entry.text}</span>
                  {now === undefined ? null : <span className="cwl-inbox-time">{relativeTime(entry.at, now)}</span>}
                </div>
              </li>
            ))}
          </ul>
        )
      ) : activeList.length === 0 ? (
        <p className="cwl-inbox-empty" data-testid="inbox-empty">
          {tab === 'done' ? '没有已处理条目。' : '没有待审核条目。'}
        </p>
      ) : (
        <ul className="cwl-inbox-list">
          {activeList.map((item) => {
            const kind = KIND_LABEL[item.kind]
            const expanded = open === item.itemId
            const sessionId = item.sessionId ?? null
            const done = showDone(item)
            const isDone = done !== undefined || item.resolvedAt !== null
            const wantsNote = !isDone && item.actions.some((action) => NOTE_ACTIONS.has(action.actionId))
            const preview = inboxFirstLine(item.body)
            return (
              <li
                key={item.itemId}
                className="cwl-inbox-item"
                data-open={expanded ? 'true' : undefined}
                data-lead={lead?.itemId === item.itemId ? 'true' : undefined}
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
                    {compact ? <CompactInboxIcon kind={item.kind} /> : kind.glyph}
                  </span>
                  <span className="cwl-inbox-row-main">
                    <span className="cwl-inbox-row-top">
                      <span className="cwl-inbox-title">{item.title}</span>
                      <span className="cwl-sr-only">{kind.label}</span>
                      {item.taskId === null ? null : <span className="cwl-sr-only">{item.taskId}</span>}
                      {now === undefined ? null : (
                        <span className="cwl-inbox-time" data-tone={!isDone && item.kind === 'approval' ? 'warn' : undefined}>
                          {!isDone && item.kind === 'approval' ? '挂起 ' : ''}{relativeTime(item.createdAt, now)}
                        </span>
                      )}
                    </span>
                    {expanded && !compact ? null : done === undefined ? (
                      <span className="cwl-inbox-preview">{preview}</span>
                    ) : (
                      <span className="cwl-inbox-preview" data-testid={`inbox-row-resolution-${item.itemId}`}>
                        已处理：{actionLabel(item, done)}{done.note === null ? '' : ` · ${done.note}`}
                      </span>
                    )}
                  </span>
                </Button>
                {expanded ? (
                  <div className="cwl-inbox-body" id={`cwl-inbox-body-${item.itemId}`} data-testid={`inbox-body-${item.itemId}`}>
                    <div className="cwl-inbox-text">
                      {(() => {
                        const lines = item.body.split('\n')
                        const nonEmpty = lines.filter((line) => line.trim() !== '').length
                        const shownLines = compact && nonEmpty > 1 ? lines.slice(1) : lines
                        return shownLines.map((line, index) => {
                          const diff = line.startsWith('−') || line.startsWith('-')
                            ? 'remove'
                            : line.startsWith('+')
                              ? 'add'
                              : undefined
                          return (
                            <span key={`${index}-${line}`} className="cwl-inbox-line" data-diff={diff}>
                              {line === '' ? '\u00a0' : line}
                            </span>
                          )
                        })
                      })()}
                    </div>
                    {item.approval === undefined ? null : (
                      <div className="cwl-inbox-meta cwl-inbox-approval" data-testid={`inbox-approval-${item.itemId}`}>
                        审批：{item.approval.tool}{item.approval.command === null ? '' : ` · ${item.approval.command}`}
                      </div>
                    )}
                    {sessionId === null ? null : (
                      <div className="cwl-inbox-meta" data-testid={`inbox-session-${item.itemId}`}>
                        会话 {sessionId}
                      </div>
                    )}
                    {done === undefined ? null : (
                      <div className="cwl-inbox-resolution" data-testid={`inbox-resolution-${item.itemId}`}>
                        已处理：{actionLabel(item, done)}{done.note === null ? '' : ` · ${done.note}`}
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
                          disabled={busy !== null || (action.actionId === 'answer' && note.trim() === '')}
                          onClick={() => runAction(item, action.actionId)}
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
      {localDone === 0 ? null : (
        <p className="cwl-inbox-done" role="status" data-testid="inbox-resolved">
          已处理 {localDone} 项
        </p>
      )}
      <div className="cwl-inbox-foot">
        <span>键盘：J / K 上下 · Enter 展开 · A 批准 · R 退回</span>
        <span>排序：优先级高的在前</span>
      </div>
    </section>
  )
}
