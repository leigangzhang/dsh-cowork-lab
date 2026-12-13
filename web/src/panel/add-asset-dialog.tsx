/**
 * 「添加资料」弹窗。版式参照 Word / Excel 插入本地文件的对话框：左侧选来源（此设备 / 链接），
 * 右侧拖放区加「浏览」和已选文件清单，右下角取消 / 添加。原型只登记名称和位置，不读文件内容。
 */
import { useRef, useState, type DragEvent, type FormEvent, type ReactElement } from 'react'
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
          <nav className="cwl-add-nav" aria-label="资料来源">
            {([['file', '此设备'], ['link', '链接']] as const).map(([id, label]) => (
              <Button
                key={id}
                variant="ghost"
                className="cwl-add-navbtn"
                testId={`studio-form-source-${id}`}
                ariaPressed={from === id}
                onClick={() => {
                  setFrom(id)
                  setError(null)
                }}
              >
                {label}
              </Button>
            ))}
          </nav>
          <div className="cwl-add-pane">
            {from === 'file' ? (
              <>
                <div
                  className="cwl-add-drop"
                  data-testid="studio-form-drop"
                  data-over={over || undefined}
                  onDragOver={(event) => onDrag(event, true)}
                  onDragLeave={() => setOver(false)}
                  onDrop={(event) => {
                    onDrag(event, false)
                    addFiles(event.dataTransfer.files)
                  }}
                >
                  <span>将文件拖到这里</span>
                  <Button variant="secondary" className="cwl-btn" testId="studio-form-browse" onClick={() => pickerRef.current?.click()}>
                    浏览…
                  </Button>
                  <input
                    ref={pickerRef}
                    type="file"
                    multiple
                    hidden
                    data-testid="studio-form-file"
                    onChange={(event) => {
                      addFiles(event.target.files)
                      event.target.value = ''
                    }}
                  />
                </div>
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
                          <button type="button" className="cwl-add-x" aria-label={`移除 ${file.name}`} onClick={() => setFiles((current) => current.filter((other) => other !== file))}>✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <>
                <label className="cwl-studio-field">
                  <span>标题</span>
                  <Input label="资料标题" value={title} onValue={setTitle} className="cwl-input" testId="studio-form-title" placeholder="例如：竞品导出流程" />
                </label>
                <label className="cwl-studio-field">
                  <span>地址</span>
                  <Input label="资料地址" value={location} onValue={setLocation} className="cwl-input" testId="studio-form-location" placeholder="https://…" />
                </label>
              </>
            )}
            {error === null ? null : <p className="cwl-studio-error" data-testid="studio-form-error" role="alert">{error}</p>}
          </div>
        </div>
        <footer className="cwl-add-foot">
          <span className="cwl-studio-form-label">添加为</span>
          <div className="cwl-studio-segments" role="group" aria-label="资料角色">
            {(['input', 'output'] as const).map((id) => (
              <Button key={id} variant="ghost" className="cwl-studio-segment" testId={`studio-form-role-${id}`} ariaPressed={role === id} onClick={() => setRole(id)}>
                {id === 'input' ? '输入' : '输出'}
              </Button>
            ))}
          </div>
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
