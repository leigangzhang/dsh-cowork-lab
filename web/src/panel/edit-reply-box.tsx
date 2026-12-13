/** 编辑态批注栏的回复框：一行输入加附件；回车发送。 */
import { useState, type ReactElement } from 'react'
import type { CommentAttachmentInput } from '../../../src/protocol/index.ts'
import { AttachmentTray, useAttachments } from './comment-attachments.tsx'

export function EditReplyBox({ disabled, onSend }: {
  readonly disabled: boolean
  /** done 在发送成功后调用，清空输入。 */
  readonly onSend: (body: string, attachments: readonly CommentAttachmentInput[], done: () => void) => void
}): ReactElement {
  const [reply, setReply] = useState('')
  const att = useAttachments()

  const send = (): void => {
    const body = reply.trim()
    if (att.reading || (body === '' && att.list.length === 0)) return
    onSend(body, att.list, () => {
      setReply('')
      att.clear()
    })
  }

  return (
    <div className="cwl-att-compose" onPaste={att.onPaste} onClick={(event) => event.stopPropagation()}>
      <input
        type="text"
        className="cwl-edit-reply-input"
        placeholder="让主题修改，或回复…"
        aria-label="回复批注"
        disabled={disabled}
        value={reply}
        onChange={(event) => setReply(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            send()
          }
        }}
      />
      <AttachmentTray pending={att} disabled={disabled} testId="edit-reply" />
    </div>
  )
}
