/**
 * 源码模式和窄栏编辑模式的批注侧栏：这两处正文旁没有批注栏，点「批注」在右侧打开这一列。
 * 只处理批注（看、回复、解决）；主题的建议要对着正文看，留在阅读里处理。
 */
import { useState, type ReactElement } from 'react'
import type { AnnotationThread, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { AttachmentList } from './comment-attachments.tsx'
import { EditReplyBox } from './edit-reply-box.tsx'
import { formatClock } from './plan-view-data.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

const AUTHOR: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '主题', master: '主会话' }

export function ThreadDrawer({ view, actions, utcOffsetMinutes }: {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}): ReactElement {
  const threads = view.threads.filter((thread) => !thread.resolved)
  const suggestions = view.suggestions.filter((suggestion) => suggestion.status === 'open').length
  return (
    <aside className="cwl-thread-drawer" aria-label="批注" data-testid="thread-drawer">
      {threads.length === 0 ? <p className="cwl-thread-drawer-note">没有未解决的批注。</p> : null}
      {threads.map((thread) => (
        <DrawerThread key={thread.threadId} thread={thread} actions={actions} utcOffsetMinutes={utcOffsetMinutes} />
      ))}
      {suggestions > 0 ? <p className="cwl-thread-drawer-note">另有 {suggestions} 处主题建议，切到「阅读」处理。</p> : null}
    </aside>
  )
}

function DrawerThread({ thread, actions, utcOffsetMinutes }: {
  readonly thread: AnnotationThread
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}): ReactElement {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = (action: () => Promise<unknown>): void => {
    setBusy(true)
    setError(null)
    action().then(
      () => setBusy(false),
      (reason: unknown) => {
        setBusy(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  return (
    <article className="cwl-thread-drawer-card" data-testid={`drawer-thread-${thread.threadId}`}>
      {thread.anchor === null ? null : <p className="cwl-thread-drawer-quote">{thread.anchor.quote}</p>}
      {thread.comments.map((comment) => (
        <div key={comment.commentId}>
          <p className="cwl-thread-drawer-who">{AUTHOR[comment.author]} · {formatClock(comment.createdAt, utcOffsetMinutes)}</p>
          {comment.body === '' ? null : <p className="cwl-thread-drawer-body">{comment.body}</p>}
          <AttachmentList items={comment.attachments} />
        </div>
      ))}
      <EditReplyBox
        disabled={actions === null || busy}
        onSend={(body, attachments, done) => {
          if (actions !== null) run(() => actions.reply(thread.threadId, body, attachments).then(done))
        }}
      />
      <Button
        variant="ghost"
        className="cwl-btn cwl-thread-drawer-resolve"
        testId={`drawer-resolve-${thread.threadId}`}
        disabled={actions === null || busy}
        onClick={() => {
          if (actions !== null) run(() => actions.resolveThread(thread.threadId, true))
        }}
      >
        解决
      </Button>
      {error === null ? null : <p className="cwl-anno-error" role="alert">{error}</p>}
    </article>
  )
}
