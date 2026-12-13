/**
 * 「添加资料」弹窗。版式参照 Word / Excel 插入本地文件的对话框：左侧选来源（此设备 / 链接），
 * 右侧拖放区加「浏览」和已选文件清单，右下角取消 / 添加。原型只登记名称和位置，不读文件内容。
 */
import { useRef, useState, type DragEvent, type FormEvent, type ReactElement, type RefObject } from 'react'
import type { StudioAsset } from '../../../src/protocol/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Input } from '../shared/ui/field.tsx'

export type NewAsset = Pick<StudioAsset, 'role' | 'source' | 'title' | 'location'>

export interface AddAssetDialogProps {
  readonly onClose: () => void
  /** 逐条登记；抛错时弹窗保留并显示原因。 */
  readonly onAdd: (asset: NewAsset) => Promise<void>
  readonly errorText: (error: unknown) => string
}

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

const extension = (name: string): string => /\.([^.]+)$/.exec(name)?.[1]?.toUpperCase() ?? '文件'

export function AddAssetDialog({ onClose, onAdd, errorText }: AddAssetDialogProps): ReactElement {
  const [from, setFrom] = useState<'file' | 'link'>('file')
  const [role, setRole] = useState<'input' | 'output'>('input')
  const [files, setFiles] = useState<readonly File[]>([])
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pickerRef = useRef<HTMLInputElement>(null)

  const addFiles = (list: FileList | null): void => {
    const next = Array.from(list ?? [])
    setFiles((current) => [...current, ...next.filter((file) => !current.some((have) => have.name === file.name))])
    setError(null)
  }

  const removeFile = (file: File): void => {
    setFiles((current) => current.filter((other) => other !== file))
  }

  // 弹窗在工作室区域里面：拖放事件不能冒泡到工作室，否则会直接登记一遍。
  const onDrag = (event: DragEvent, active: boolean): void => {
    event.preventDefault()
    event.stopPropagation()
    setOver(active)
  }

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      if (from === 'link') {
        await onAdd({ role, source: 'link', title, location })
      } else {
        for (const file of files) {
          await onAdd({ role, source: 'upload', title: file.name, location: `uploads/${file.name}` })
          setFiles((current) => current.filter((other) => other !== file))
        }
      }
      onClose()
    } catch (reason) {
      setError(errorText(reason))
      setBusy(false)
    }
  }

  return (
    <dialog
      className="cwl-add-dialog"
      aria-label="添加资料"
      data-testid="studio-form"
      ref={(node) => {
        if (node !== null && !node.open) node.showModal()
      }}
      onClose={onClose}
      onDragOver={(event) => onDrag(event, over)}
      onDrop={(event) => onDrag(event, false)}
    >
      <form onSubmit={submit}>
        <header className="cwl-add-head">
          <h3>添加资料</h3>
          <button type="button" className="cwl-add-x" aria-label="关闭" onClick={onClose}>✕</button>
        </header>
        <div className="cwl-add-body">
          <SourceNav
            from={from}
            onPick={(source) => {
              setFrom(source)
              setError(null)
            }}
          />
          <div className="cwl-add-pane">
            {from === 'file' ? (
              <>
                <FileDrop
                  over={over}
                  pickerRef={pickerRef}
                  onDrag={onDrag}
                  onDragLeave={() => setOver(false)}
                  onAddFiles={addFiles}
                  onBrowse={() => pickerRef.current?.click()}
                />
                <FilesTable files={files} onRemove={removeFile} />
              </>
            ) : (
              <LinkFields
                title={title}
                location={location}
                onTitle={setTitle}
                onLocation={setLocation}
              />
            )}
            {error === null ? null : <p className="cwl-studio-error" data-testid="studio-form-error" role="alert">{error}</p>}
          </div>
        </div>
        <footer className="cwl-add-foot">
          <span className="cwl-studio-form-label">添加为</span>
          <RolePicker role={role} onRole={setRole} />
          <span className="cwl-add-spacer" />
          <Button variant="ghost" className="cwl-btn" testId="studio-form-cancel" onClick={onClose}>取消</Button>
          <Button variant="primary" className="cwl-btn" type="submit" testId="studio-form-submit" disabled={busy || (from === 'file' && files.length === 0)}>
            添加
          </Button>
        </footer>
      </form>
    </dialog>
  )
}

function SourceNav({
  from,
  onPick,
}: {
  readonly from: 'file' | 'link'
  readonly onPick: (source: 'file' | 'link') => void
}): ReactElement {
  return (
    <nav className="cwl-add-nav" aria-label="资料来源">
      {([['file', '此设备'], ['link', '链接']] as const).map(([id, label]) => (
        <Button
          key={id}
          variant="ghost"
          className="cwl-add-navbtn"
          testId={`studio-form-source-${id}`}
          ariaPressed={from === id}
          onClick={() => onPick(id)}
        >
          {label}
        </Button>
      ))}
    </nav>
  )
}

/** 拖放区：拖入、浏览按钮与隐藏的文件选择框。 */
function FileDrop({
  over,
  pickerRef,
  onDrag,
  onDragLeave,
  onAddFiles,
  onBrowse,
}: {
  readonly over: boolean
  readonly pickerRef: RefObject<HTMLInputElement>
  readonly onDrag: (event: DragEvent, active: boolean) => void
  readonly onDragLeave: () => void
  readonly onAddFiles: (list: FileList | null) => void
  readonly onBrowse: () => void
}): ReactElement {
  return (
    <div
      className="cwl-add-drop"
      data-testid="studio-form-drop"
      data-over={over || undefined}
      onDragOver={(event) => onDrag(event, true)}
      onDragLeave={onDragLeave}
      onDrop={(event) => {
        onDrag(event, false)
        onAddFiles(event.dataTransfer.files)
      }}
    >
      <span>将文件拖到这里</span>
      <Button variant="secondary" className="cwl-btn" testId="studio-form-browse" onClick={onBrowse}>
        浏览…
      </Button>
      <input
        ref={pickerRef}
        type="file"
        multiple
        hidden
        data-testid="studio-form-file"
        onChange={(event) => {
          onAddFiles(event.target.files)
          event.target.value = ''
        }}
      />
    </div>
  )
}

/** 已选文件清单；空清单占一行提示。 */
function FilesTable({
  files,
  onRemove,
}: {
  readonly files: readonly File[]
  readonly onRemove: (file: File) => void
}): ReactElement {
  return (
    <table className="cwl-add-files">
      <thead>
        <tr><th>名称</th><th>类型</th><th>大小</th><th aria-label="移除" /></tr>
      </thead>
      <tbody>
        {files.length === 0 ? (
          <tr><td colSpan={4} className="cwl-add-none">还没有选择文件</td></tr>
        ) : files.map((file) => (
          <tr key={file.name} data-testid="studio-form-picked">
            <td title={file.name}>{file.name}</td>
            <td>{extension(file.name)}</td>
            <td>{sizeLabel(file.size)}</td>
            <td>
              <button type="button" className="cwl-add-x" aria-label={`移除 ${file.name}`} onClick={() => onRemove(file)}>✕</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** 链接来源的两个字段：标题与地址。 */
function LinkFields({
  title,
  location,
  onTitle,
  onLocation,
}: {
  readonly title: string
  readonly location: string
  readonly onTitle: (value: string) => void
  readonly onLocation: (value: string) => void
}): ReactElement {
  return (
    <>
      <label className="cwl-studio-field">
        <span>标题</span>
        <Input label="资料标题" value={title} onValue={onTitle} className="cwl-input" testId="studio-form-title" placeholder="例如：竞品导出流程" />
      </label>
      <label className="cwl-studio-field">
        <span>地址</span>
        <Input label="资料地址" value={location} onValue={onLocation} className="cwl-input" testId="studio-form-location" placeholder="https://…" />
      </label>
    </>
  )
}

function RolePicker({
  role,
  onRole,
}: {
  readonly role: 'input' | 'output'
  readonly onRole: (role: 'input' | 'output') => void
}): ReactElement {
  return (
    <div className="cwl-studio-segments" role="group" aria-label="资料角色">
      {(['input', 'output'] as const).map((id) => (
        <Button key={id} variant="ghost" className="cwl-studio-segment" testId={`studio-form-role-${id}`} ariaPressed={role === id} onClick={() => onRole(id)}>
          {id === 'input' ? '输入' : '输出'}
        </Button>
      ))}
    </div>
  )
}
