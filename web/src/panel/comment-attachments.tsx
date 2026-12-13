/**
 * 批注附件（协议 1.12.0）：贴图、选文件、待发清单、已发附件的缩略图与预览。
 * 行为按 dsh-cowork 的评论输入框：可粘贴图片，「附件」按钮多选图片和文本类文件。
 * 原型把文件读成 data: URL 直接存进评论；迁回时换成先上传再存地址。
 */
import { useRef, useState, type ClipboardEvent, type ReactElement } from 'react'
import {
  COMMENT_ATTACHMENT_MAX_BYTES,
  COMMENT_ATTACHMENT_MAX_COUNT,
  type CommentAttachment,
  type CommentAttachmentInput,
} from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,.txt,.md,.markdown,.csv,.tsv,.json'
const ALLOWED_NAME = /\.(png|jpe?g|webp|gif|txt|md|markdown|csv|tsv|json)$/i

const isImage = (file: { readonly mediaType: string }): boolean => /^image\/(png|jpeg|webp|gif)$/.test(file.mediaType)

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function readFile(file: File): Promise<CommentAttachmentInput> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ name: file.name, mediaType: file.type || 'text/plain', size: file.size, url: String(reader.result) })
    reader.onerror = () => reject(reader.error ?? new Error('读取失败'))
    reader.readAsDataURL(file)
  })
}

export interface PendingAttachments {
  readonly list: readonly CommentAttachmentInput[]
  readonly reading: boolean
  readonly error: string | null
  readonly add: (files: readonly File[]) => void
  readonly remove: (index: number) => void
  readonly clear: () => void
  /** 挂在输入框外层：剪贴板里有文件时收进清单。 */
  readonly onPaste: (event: ClipboardEvent) => void
}

export function useAttachments(): PendingAttachments {
  const [list, setList] = useState<readonly CommentAttachmentInput[]>([])
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const add = (files: readonly File[]): void => {
    if (files.length === 0) return
    const accepted = files.filter((file) => ALLOWED_NAME.test(file.name) && file.size <= COMMENT_ATTACHMENT_MAX_BYTES)
    const room = COMMENT_ATTACHMENT_MAX_COUNT - list.length
    setError(
      accepted.length < files.length ? '只支持图片和文本类文件，单个不超过 2 MB'
        : accepted.length > room ? `最多 ${COMMENT_ATTACHMENT_MAX_COUNT} 个附件` : null,
    )
    setReading(true)
    Promise.all(accepted.slice(0, Math.max(0, room)).map(readFile)).then(
      (read) => {
        setList((current) => [...current, ...read].slice(0, COMMENT_ATTACHMENT_MAX_COUNT))
        setReading(false)
      },
      () => {
        setError('读取文件失败')
        setReading(false)
      },
    )
  }

  return {
    list,
    reading,
    error,
    add,
    remove: (index) => setList((current) => current.filter((_, at) => at !== index)),
    clear: () => {
      setList([])
      setError(null)
    },
    onPaste: (event) => {
      const files = Array.from(event.clipboardData.files)
      if (files.length === 0) return
      event.preventDefault()
      add(files)
    },
  }
}

/** 输入框下面的「附件」按钮和待发清单。 */
export function AttachmentTray({ pending, disabled, testId }: {
  readonly pending: PendingAttachments
  readonly disabled: boolean
  readonly testId: string
}): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className="cwl-att-tray" onClick={(event) => event.stopPropagation()}>
      <Button variant="ghost" className="cwl-btn cwl-att-pick" testId={`${testId}-attach`} disabled={disabled} onClick={() => inputRef.current?.click()}>
        ＋ 图片 / 文件
      </Button>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        data-testid={`${testId}-file`}
        onChange={(event) => {
          pending.add(Array.from(event.target.files ?? []))
          event.target.value = ''
        }}
      />
      {pending.list.map((file, index) => (
        <span className="cwl-att-chip" key={`${file.name}-${index}`} data-testid={`${testId}-pending`}>
          {isImage(file) ? <img src={file.url} alt="" /> : null}
          <span className="cwl-att-name" title={file.name}>{file.name}</span>
          <button type="button" aria-label={`移除附件 ${file.name}`} disabled={disabled} onClick={() => pending.remove(index)}>✕</button>
        </span>
      ))}
      {pending.reading ? <span className="cwl-att-note">读取中…</span> : null}
      {pending.error === null ? null : <span className="cwl-att-note" role="alert">{pending.error}</span>}
    </div>
  )
}

/** 评论里的附件：图片给缩略图（点开看大图），其他文件点了下载。 */
export function AttachmentList({ items }: { readonly items: readonly CommentAttachment[] | undefined }): ReactElement | null {
  const [preview, setPreview] = useState<CommentAttachment | null>(null)
  if (items === undefined || items.length === 0) return null
  return (
    <div className="cwl-att-list" data-testid="comment-attachments" onClick={(event) => event.stopPropagation()}>
      {items.map((file) => isImage(file) ? (
        <button type="button" className="cwl-att-thumb" key={file.attachmentId} aria-label={`查看图片 ${file.name}`} onClick={() => setPreview(file)}>
          <img src={file.url} alt={file.name} />
        </button>
      ) : (
        <a className="cwl-att-chip" key={file.attachmentId} href={file.url} download={file.name}>
          <span className="cwl-att-name" title={file.name}>{file.name}</span>
          <span className="cwl-att-note">{sizeLabel(file.size)}</span>
        </a>
      ))}
      {preview === null ? null : (
        <dialog
          className="cwl-att-preview"
          aria-label={preview.name}
          ref={(node) => {
            if (node !== null && !node.open) node.showModal()
          }}
          onClose={() => setPreview(null)}
          onClick={() => setPreview(null)}
        >
          <img src={preview.url} alt={preview.name} />
          <p>{preview.name} · {sizeLabel(preview.size)}</p>
        </dialog>
      )}
    </div>
  )
}
