/**
 * Artifact 工作室（P6 补充，T-0044）：左侧主区 Cowork 标签里的卡片网格 / 列表。
 *
 * - 数据来自 live.studioSnapshot()：资料投影 + studioEntries 的三类条目 + 工作项视图（缩略图用）；
 *   收到任意项目事件后按 seq 重读。
 * - 类别筛选（全部 / 报告 / 决策记录 / 工作项 / 输出 / 输入，带计数）与来源筛选（全部 / 已关联会话 / 未绑定）。
 * - 网格 / 列表两种视图。网格卡片缩略区按类别着色；文档与图表缩略图是渲染结果，不显示源码（图表末尾有语法错误时
 *   画最长的有效前缀）。列表是文件浏览器式单行：类型图标、名称、种类、说明、时间、操作。
 * - 右上角按名称或文件名搜索，与类别、来源筛选叠加。
 * - 操作按类型（T-0053）：工作项「查看」（打开来源要面板按任务选中，当前没有入口）；
 *   报告「查看 / 打开来源」；决策「查看 / 项目记忆」；输出「预览 / 下载 / 删除」；
 *   输入「查看（链接为打开）/ 编辑 / 删除」。「+ 添加资料」表单，拖文件进来登记为未绑定输入资料
 *   （原型不存文件内容）。
 * - 工作项标签复用 host-sim 的 openWorkItem；报告切到右侧 Cowork 面板的计划 / 收件箱。
 */
import { useEffect, useMemo, useState, type DragEvent, type FormEvent, type ReactElement } from 'react'
import { render as renderDiagram } from 'pele'
import type {
  StudioAsset,
  StudioEntry,
  WorkItemView,
} from '../../../src/protocol/index.ts'
import {
  DEFAULT_RUN_PARAMS,
  type StudioCategory,
} from '../../../src/protocol/index.ts'
import {
  EMPTY_STUDIO_ASSETS,
  parseCanvasScene,
  StudioError,
} from '../../../src/core/index.ts'
import { openCoworkPanel, openWorkItem } from '../host/host-sim.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip, type ChipTone } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { Input } from '../shared/ui/field.tsx'
import type { LiveCore, LiveStudioSnapshot } from './live.ts'
import { formatClock } from './plan-view-data.ts'
import { CanvasMiniature, thumbnailModel } from './canvas-thumbnail.tsx'
import { renderValidPrefix } from './diagram-view.tsx'
import { MarkdownText } from '../host/markdown-text.tsx'

const CATEGORY_LABEL: Readonly<Record<StudioCategory, string>> = {
  report: '报告',
  decision: '决策记录',
  'work-item': '工作项',
  output: '输出',
  input: '输入',
}

const CATEGORY_TONE: Readonly<Record<StudioCategory, ChipTone>> = {
  report: 'accent',
  decision: 'model',
  'work-item': 'neutral',
  output: 'ok',
  input: 'neutral',
}

const CATEGORY_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'report', label: '报告' },
  { id: 'decision', label: '决策记录' },
  { id: 'work-item', label: '工作项' },
  { id: 'output', label: '输出' },
  { id: 'input', label: '输入' },
] as const
type CategoryFilter = (typeof CATEGORY_FILTERS)[number]['id']

const SOURCE_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'linked', label: '已关联会话' },
  { id: 'unlinked', label: '未绑定' },
] as const
type SourceFilter = (typeof SOURCE_FILTERS)[number]['id']

const VIEWS = [
  { id: 'grid', label: '网格' },
  { id: 'list', label: '列表' },
] as const
type StudioView = (typeof VIEWS)[number]['id']

function studioErrorMessage(error: unknown): string {
  if (error instanceof StudioError) {
    switch (error.code) {
      case 'empty_field': return '标题和地址不能为空。'
      case 'invalid_link': return '链接资料必须以 http:// 或 https:// 开头。'
      case 'duplicate': return '这个地址已经登记过了。'
      case 'unknown_asset': return '资料不存在，可能已被删除。'
      case 'no_change': return '没有改动。'
    }
  }
  return '操作失败，请重试。'
}

/** 文档缩略图只渲染开头这么多行，够填满缩略区。 */
const DOC_PREVIEW_LINES = 24

/** 缩略图里的链接、勾选框不可聚焦、不可点。 */
function makeInert(element: HTMLDivElement | null): void {
  element?.setAttribute('inert', '')
}

function idPrefixOf(workItemId: string): string {
  const safe = workItemId.replace(/[^A-Za-z0-9_-]/g, '')
  return `cwl-studio-${safe === '' ? 'item' : safe}`
}

/** 整份能画就画整份；末尾有语法错误时画最长的有效前缀；都不行返回 null。 */
function diagramThumbnail(text: string, workItemId: string): string | null {
  const idPrefix = idPrefixOf(workItemId)
  try {
    return renderDiagram(text, { links: false, images: false, idPrefix }).svg
  } catch {
    return renderValidPrefix(text, idPrefix)?.svg ?? null
  }
}

function StudioThumbnail({ view }: { readonly view: WorkItemView }): ReactElement {
  const { item } = view
  const diagram = useMemo(
    () => (item.kind === 'diagram' ? diagramThumbnail(item.text, item.workItemId) : null),
    [item.kind, item.text, item.workItemId],
  )
  const canvas = useMemo(() => {
    if (item.kind !== 'canvas') return null
    const scene = parseCanvasScene(item.text)
    return scene === null ? null : thumbnailModel(scene, 24)
  }, [item.kind, item.text])

  if (item.kind === 'diagram') {
    return diagram === null ? (
      <span className="cwl-studio-file" data-tone="neutral">图表</span>
    ) : (
      <div
        className="cwl-studio-diagram cwl-diagram-svg"
        // Pele 转义图表文字并禁用了 links / images；缩略图不接触网络。
        dangerouslySetInnerHTML={{ __html: diagram }}
      />
    )
  }
  if (item.kind === 'canvas') {
    return canvas === null ? (
      <pre className="cwl-studio-md">画布无法解析</pre>
    ) : (
      <div className="cwl-studio-canvas">
        <CanvasMiniature model={canvas} />
      </div>
    )
  }
  return (
    <div className="cwl-studio-doc" ref={makeInert} aria-hidden="true">
      <MarkdownText text={item.text.split('\n').slice(0, DOC_PREVIEW_LINES).join('\n')} />
    </div>
  )
}

function ReportThumbnail({ subtype }: { readonly subtype: string }): ReactElement {
  if (subtype === '重规划') {
    return (
      <div className="cwl-studio-replan" role="img" aria-label="重规划缩略图">
        <span className="cwl-studio-replan-node" />
        <span className="cwl-studio-replan-line" />
        <span className="cwl-studio-replan-node" />
        <span className="cwl-studio-replan-line" />
        <span className="cwl-studio-replan-node" />
      </div>
    )
  }
  return (
    <div className="cwl-studio-report-bars" role="img" aria-label="报告缩略图">
      <span className="cwl-studio-report-bar cwl-studio-report-bar-1" />
      <span className="cwl-studio-report-bar cwl-studio-report-bar-2" />
      <span className="cwl-studio-report-bar cwl-studio-report-bar-3" />
      <span className="cwl-studio-report-blocks">
        <span className="cwl-studio-report-block" data-tone="ok" />
        <span className="cwl-studio-report-block" data-tone="ok" />
        <span className="cwl-studio-report-block" data-tone="warn" />
      </span>
    </div>
  )
}

function DecisionThumbnail(): ReactElement {
  return (
    <span className="cwl-studio-quote" aria-hidden="true">“</span>
  )
}

function fileLabel(asset: StudioAsset): string {
  const name = asset.location.slice(asset.location.lastIndexOf('/') + 1)
  return name === '' ? asset.location : name
}

function uploadLabel(asset: StudioAsset): string {
  const name = asset.location.slice(asset.location.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '文件' : name.slice(dot + 1).toUpperCase()
}

function Thumbnail({
  entry,
  view,
  asset,
}: {
  readonly entry: StudioEntry
  readonly view: WorkItemView | undefined
  readonly asset: StudioAsset | undefined
}): ReactElement {
  if (entry.category === 'work-item') {
    return view === undefined
      ? <span className="cwl-studio-file" data-tone="neutral">工作项</span>
      : <StudioThumbnail view={view} />
  }
  if (entry.category === 'report') return <ReportThumbnail subtype={entry.subtype} />
  if (entry.category === 'decision') return <DecisionThumbnail />
  if (entry.category === 'output') {
    return <span className="cwl-studio-file" data-tone="success">{asset === undefined ? '文件' : fileLabel(asset)}</span>
  }
  if (asset?.source === 'link') {
    return <span className="cwl-studio-file" data-tone="neutral">↗ 链接</span>
  }
  return <span className="cwl-studio-file" data-tone="neutral">{asset === undefined ? '文件' : uploadLabel(asset)}</span>
}

const ICON_PATHS = {
  document: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  diagram: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  canvas: 'M4 20l4-1L19 8l-3-3L5 16zM13 8l3 3',
  report: 'M5 3h14v18H5zM9 16v-3M12 16V9M15 16v-5',
  decision: 'M12 3l9 9-9 9-9-9zM8.5 12l2.5 2.5 4.5-5',
  link: 'M10 14l4-4M8 12l-2 2a3 3 0 004 4l2-2M16 12l2-2a3 3 0 00-4-4l-2 2',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
} as const

/** 列表行首的类型图标：缩略图在一行高里看不清，只标类型。 */
function TypeIcon({ entry, view, asset }: {
  readonly entry: StudioEntry
  readonly view: WorkItemView | undefined
  readonly asset: StudioAsset | undefined
}): ReactElement {
  const kind: keyof typeof ICON_PATHS = entry.category === 'work-item'
    ? view?.item.kind === 'diagram' ? 'diagram' : view?.item.kind === 'canvas' ? 'canvas' : 'document'
    : entry.category === 'report' ? 'report'
      : entry.category === 'decision' ? 'decision'
        : asset?.source === 'link' ? 'link' : 'file'
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[kind]} />
    </svg>
  )
}

/** 搜索用的文件名：资料取地址最后一段，工作项与决策记录取正文路径最后一段。 */
function fileNameOf(view: WorkItemView | undefined, asset: StudioAsset | undefined): string {
  if (asset !== undefined) return fileLabel(asset)
  const path = view?.item.path ?? ''
  return path.slice(path.lastIndexOf('/') + 1)
}

export interface ArtifactStudioProps {
  /** null：没有 live 核心（?demo=p1 / p2 或空壳）。 */
  readonly live: LiveCore | null
  /** live 投影的 seq；任意项目事件后变化，用来重读工作室。 */
  readonly seq: number
  /** 演示 / 截图用：强制空状态。 */
  readonly forceEmpty?: boolean
  readonly utcOffsetMinutes?: number
}

export function ArtifactStudio({
  live,
  seq,
  forceEmpty = false,
  utcOffsetMinutes = DEFAULT_RUN_PARAMS.utcOffsetMinutes,
}: ArtifactStudioProps): ReactElement {
  const [snapshot, setSnapshot] = useState<LiveStudioSnapshot | null>(null)
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [source, setSource] = useState<SourceFilter>('all')
  const [view, setView] = useState<StudioView>('grid')
  const [query, setQuery] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [formRole, setFormRole] = useState<'input' | 'output'>('input')
  const [formSource, setFormSource] = useState<'link' | 'file'>('link')
  const [formTitle, setFormTitle] = useState('')
  const [formLocation, setFormLocation] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  // T-0048：资料卡就地编辑。
  const [editId, setEditId] = useState<string | null>(null)
  const [editRole, setEditRole] = useState<'input' | 'output'>('input')
  const [editTitle, setEditTitle] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)

  useEffect(() => {
    if (live === null) {
      setSnapshot({ assets: EMPTY_STUDIO_ASSETS, entries: [], views: [] })
      return undefined
    }
    let alive = true
    void live.studioSnapshot().then(
      (loaded) => {
        if (alive) setSnapshot(loaded)
      },
      (reason: unknown) => {
        console.error('工作室读取失败', reason)
        if (alive) setSnapshot({ assets: EMPTY_STUDIO_ASSETS, entries: [], views: [] })
      },
    )
    return () => {
      alive = false
    }
  }, [live, seq, refresh])

  const entries = forceEmpty ? [] : snapshot?.entries ?? []
  const assets = snapshot?.assets ?? EMPTY_STUDIO_ASSETS
  const viewById = useMemo(() => {
    const map = new Map<string, WorkItemView>()
    for (const itemView of snapshot?.views ?? []) map.set(itemView.item.workItemId, itemView)
    return map
  }, [snapshot])

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of entries) map.set(entry.category, (map.get(entry.category) ?? 0) + 1)
    return map
  }, [entries])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false
      if (source !== 'all' && (source === 'linked') !== entry.linked) return false
      if (needle === '') return true
      const asset = entry.target.kind === 'asset' ? assets.assets.get(entry.target.assetId) : undefined
      const itemView = entry.target.kind === 'work-item' ? viewById.get(entry.target.workItemId) : undefined
      return `${entry.title}\n${fileNameOf(itemView, asset)}`.toLowerCase().includes(needle)
    })
  }, [entries, category, source, query, assets, viewById])

  const linkedCount = entries.filter((entry) => entry.linked).length
  const loading = live !== null && snapshot === null && !forceEmpty

  const reload = (): void => setRefresh((value) => value + 1)

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setActionError(null)
    try {
      await task()
      reload()
    } catch (error) {
      setActionError(studioErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const submitForm = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (live === null || busy) return
    setFormError(null)
    setBusy(true)
    try {
      await live.studioCommands.addAsset({
        role: formRole,
        source: formSource,
        title: formTitle,
        location: formLocation,
        sessionId: null,
        taskId: null,
      })
      setFormOpen(false)
      setFormTitle('')
      setFormLocation('')
      reload()
    } catch (error) {
      setFormError(studioErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const dropFiles = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault()
    setDragging(false)
    if (live === null || busy) return
    const files = Array.from(event.dataTransfer.files)
    if (files.length === 0) return
    void run(async () => {
      for (const file of files) {
        await live.studioCommands.addAsset({
          role: 'input',
          source: 'upload',
          title: file.name,
          location: `uploads/${file.name}`,
          sessionId: null,
          taskId: null,
        })
      }
    })
  }

  const removeAsset = (assetId: string): void => {
    if (live === null) return
    void run(async () => {
      await live.studioCommands.removeAsset({ assetId })
      setDeleteId(null)
      if (previewId === assetId) setPreviewId(null)
    })
  }

  const startEdit = (asset: StudioAsset): void => {
    setEditId(asset.assetId)
    setEditRole(asset.role)
    setEditTitle(asset.title)
    setEditLocation(asset.location)
    setEditError(null)
    setDeleteId(null)
  }

  const saveEdit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (live === null || editId === null || busy) return
    setEditError(null)
    setBusy(true)
    try {
      await live.studioCommands.updateAsset({ assetId: editId, role: editRole, title: editTitle, location: editLocation })
      setEditId(null)
      // 改了角色：当前停在旧类别时跟着切过去，卡片不会凭空消失。
      if (category === 'input' || category === 'output') setCategory(editRole)
      reload()
    } catch (error) {
      setEditError(studioErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const openEntry = (entry: StudioEntry): void => {
    if (entry.target.kind === 'work-item') {
      openWorkItem(entry.target.workItemId, entry.title)
      return
    }
    if (entry.target.kind === 'inbox') {
      openCoworkPanel('topics', entry.target.itemId)
      return
    }
    if (entry.target.kind === 'plan') {
      openCoworkPanel('plan')
      return
    }
    const asset = assets.assets.get(entry.target.assetId)
    if (asset === undefined) return
    if (asset.source === 'link') {
      window.open(asset.location, '_blank', 'noopener,noreferrer')
      return
    }
    setPreviewId(asset.assetId)
  }

  const emptyText = entries.length === 0
    ? '工作室里还没有条目。添加资料，或等工作项产出。'
    : '没有符合筛选条件的条目。换个类别、来源或搜索词试试。'

  const preview = previewId === null ? null : assets.assets.get(previewId) ?? null

  return (
    <section
      className="cwl-studio"
      data-testid="artifact-studio"
      aria-label="Artifact 工作室"
      data-view={view}
      data-category={category}
      data-source={source}
      data-dragging={dragging ? 'true' : 'false'}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={dropFiles}
    >
      <header className="cwl-studio-head">
        <div className="cwl-studio-heading">
          <h2 className="cwl-studio-title">Artifact 工作室</h2>
          <span className="cwl-studio-count" data-testid="studio-count">
            {entries.length} 项 · {linkedCount} 项关联会话
          </span>
        </div>
        <div className="cwl-studio-tools">
          <Input
            label="按名称或文件名搜索"
            value={query}
            onValue={setQuery}
            className="cwl-studio-search"
            testId="studio-search"
            placeholder="搜索文件名"
          />
          <div className="cwl-studio-viewtoggle" role="group" aria-label="视图">
            {VIEWS.map((entry) => (
              <Button
                key={entry.id}
                variant="ghost"
                className="cwl-studio-viewbtn"
                testId={`studio-view-${entry.id}`}
                ariaPressed={view === entry.id}
                onClick={() => setView(entry.id)}
              >
                {entry.label}
              </Button>
            ))}
          </div>
          <Button
            variant="primary"
            className="cwl-btn cwl-studio-add"
            testId="studio-add-open"
            ariaExpanded={formOpen}
            onClick={() => {
              setFormOpen((open) => !open)
              setFormError(null)
            }}
          >
            + 添加资料
          </Button>
        </div>
      </header>

      {formOpen ? (
        <form
          className="cwl-studio-form"
          data-testid="studio-form"
          onSubmit={submitForm}
        >
          <div className="cwl-studio-form-row">
            <span className="cwl-studio-form-label">角色</span>
            <div className="cwl-studio-segments" role="group" aria-label="资料角色">
              {(['input', 'output'] as const).map((role) => (
                <Button
                  key={role}
                  variant="ghost"
                  className="cwl-studio-segment"
                  testId={`studio-form-role-${role}`}
                  ariaPressed={formRole === role}
                  onClick={() => setFormRole(role)}
                >
                  {role === 'input' ? '输入' : '输出'}
                </Button>
              ))}
            </div>
            <span className="cwl-studio-form-label">来源</span>
            <div className="cwl-studio-segments" role="group" aria-label="资料来源">
              {(['link', 'file'] as const).map((kind) => (
                <Button
                  key={kind}
                  variant="ghost"
                  className="cwl-studio-segment"
                  testId={`studio-form-source-${kind}`}
                  ariaPressed={formSource === kind}
                  onClick={() => setFormSource(kind)}
                >
                  {kind === 'link' ? '链接' : '文件'}
                </Button>
              ))}
            </div>
          </div>
          <label className="cwl-studio-field">
            <span>标题</span>
            <Input
              label="资料标题"
              value={formTitle}
              onValue={setFormTitle}
              className="cwl-input"
              testId="studio-form-title"
              placeholder="例如：竞品导出流程"
            />
          </label>
          <label className="cwl-studio-field">
            <span>地址</span>
            <Input
              label="资料地址"
              value={formLocation}
              onValue={setFormLocation}
              className="cwl-input"
              testId="studio-form-location"
              placeholder={formSource === 'link' ? 'https://…' : 'uploads/…'}
            />
          </label>
          <div className="cwl-studio-form-actions">
            <Button
              variant="primary"
              className="cwl-btn"
              type="submit"
              testId="studio-form-submit"
              disabled={busy}
            >
              添加
            </Button>
            <Button
              variant="ghost"
              className="cwl-btn"
              testId="studio-form-cancel"
              onClick={() => {
                setFormOpen(false)
                setFormError(null)
              }}
            >
              取消
            </Button>
          </div>
          {formError === null ? null : (
            <p className="cwl-studio-error" data-testid="studio-form-error" role="alert">{formError}</p>
          )}
        </form>
      ) : null}

      {actionError === null ? null : (
        <p className="cwl-studio-error" data-testid="studio-alert" role="alert">{actionError}</p>
      )}

      <div className="cwl-studio-filterbar">
        <div className="cwl-studio-chips" role="group" aria-label="类别" data-testid="studio-category-filter">
          {CATEGORY_FILTERS.map((entry) => (
            <Button
              key={entry.id}
              variant="ghost"
              className="cwl-studio-chip"
              testId={`studio-category-${entry.id}`}
              ariaPressed={category === entry.id}
              onClick={() => setCategory(entry.id)}
            >
              <span>
                {entry.label}{' '}
                <span className="cwl-studio-chip-count">
                  {entry.id === 'all' ? entries.length : counts.get(entry.id) ?? 0}
                </span>
              </span>
            </Button>
          ))}
        </div>
        <div className="cwl-studio-filter-sep" aria-hidden="true" />
        <div className="cwl-studio-sources" role="group" aria-label="来源" data-testid="studio-source-filter">
          <span className="cwl-studio-source-label">来源</span>
          {SOURCE_FILTERS.map((entry) => (
            <Button
              key={entry.id}
              variant="ghost"
              className="cwl-studio-chip"
              testId={`studio-source-${entry.id}`}
              ariaPressed={source === entry.id}
              onClick={() => setSource(entry.id)}
            >
              {entry.label}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="cwl-studio-stage">
          <EmptyState className="cwl-empty" role="status" testId="studio-loading">
            正在读取工作室…
          </EmptyState>
        </div>
      ) : filtered.length === 0 ? (
        <div className="cwl-studio-stage">
          <EmptyState className="cwl-empty" role="status" testId="studio-empty">
            <span className="cwl-studio-empty-text">{emptyText}</span>
          </EmptyState>
        </div>
      ) : (
        <div className={view === 'grid' ? 'cwl-studio-grid' : 'cwl-studio-list'} data-testid="studio-entries">
          {filtered.map((entry) => {
            const asset = entry.target.kind === 'asset' ? assets.assets.get(entry.target.assetId) : undefined
            const itemView = entry.target.kind === 'work-item' ? viewById.get(entry.target.workItemId) : undefined
            const isDeleting = deleteId === entry.entryId
            const chipTone: ChipTone = entry.category === 'report' && entry.subtype === '重规划'
              ? 'warn'
              : CATEGORY_TONE[entry.category]
            return (
              <article
                className="cwl-studio-card"
                key={entry.entryId}
                data-testid={`studio-card-${entry.entryId}`}
                data-category={entry.category}
              >
                <div className="cwl-studio-thumb" data-category={entry.category} data-subtype={entry.subtype}>
                  {view === 'grid'
                    ? <Thumbnail entry={entry} view={itemView} asset={asset} />
                    : <TypeIcon entry={entry} view={itemView} asset={asset} />}
                </div>
                <div className="cwl-studio-card-body">
                  <div className="cwl-studio-card-meta">
                    <Chip className="cwl-chip" tone={chipTone}>
                      {CATEGORY_LABEL[entry.category]} · {entry.subtype}
                    </Chip>
                    <time className="cwl-studio-time" dateTime={entry.at}>
                      {formatClock(entry.at, utcOffsetMinutes)}
                    </time>
                  </div>
                  {asset !== undefined && editId === asset.assetId ? (
                    <form
                      className="cwl-studio-form cwl-studio-edit"
                      data-testid={`studio-edit-${entry.entryId}`}
                      onSubmit={saveEdit}
                    >
                      <div className="cwl-studio-segments" role="group" aria-label="资料角色">
                        {(['input', 'output'] as const).map((role) => (
                          <Button
                            key={role}
                            variant="ghost"
                            className="cwl-studio-segment"
                            testId={`studio-edit-role-${role}`}
                            ariaPressed={editRole === role}
                            onClick={() => setEditRole(role)}
                          >
                            {role === 'input' ? '输入' : '输出'}
                          </Button>
                        ))}
                      </div>
                      <label className="cwl-studio-field">
                        <span>标题</span>
                        <Input
                          label="资料标题"
                          value={editTitle}
                          onValue={setEditTitle}
                          className="cwl-input"
                          testId="studio-edit-title"
                        />
                      </label>
                      <label className="cwl-studio-field">
                        <span>地址</span>
                        <Input
                          label="资料地址"
                          value={editLocation}
                          onValue={setEditLocation}
                          className="cwl-input"
                          testId="studio-edit-location"
                        />
                      </label>
                      {editError === null ? null : (
                        <p className="cwl-studio-error" role="alert" data-testid="studio-edit-error">{editError}</p>
                      )}
                      <div className="cwl-studio-form-actions">
                        <Button variant="primary" className="cwl-btn" type="submit" testId="studio-edit-save" disabled={busy}>
                          保存
                        </Button>
                        <Button variant="ghost" className="cwl-btn" testId="studio-edit-cancel" onClick={() => setEditId(null)}>
                          取消
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <>
                  <h3 className="cwl-studio-card-title" title={entry.title}>{entry.title}</h3>
                  <p className="cwl-studio-card-subtitle" title={entry.subtitle}>{entry.subtitle}</p>
                  <div className="cwl-studio-actions">
                    {entry.category === 'work-item' || entry.category === 'report' || entry.category === 'decision' ? (
                      <Button
                        variant="ghost"
                        className="cwl-studio-action"
                        testId={`studio-open-${entry.entryId}`}
                        onClick={() => openEntry(entry)}
                      >
                        查看
                      </Button>
                    ) : null}
                    {entry.category === 'work-item' && itemView?.item.taskId != null ? (
                      <Button
                        variant="ghost"
                        className="cwl-studio-action"
                        testId={`studio-source-${entry.entryId}`}
                        onClick={() => openCoworkPanel('plan', null, itemView.item.taskId)}
                      >
                        打开来源
                      </Button>
                    ) : null}
                    {entry.category === 'report' ? (
                      <Button
                        variant="ghost"
                        className="cwl-studio-action"
                        testId={`studio-source-${entry.entryId}`}
                        onClick={() => {
                          if (entry.subtype === '评审' && entry.sessionId !== null) {
                            openCoworkPanel('topics')
                          } else {
                            openEntry(entry)
                          }
                        }}
                      >
                        {entry.subtype === '评审' ? '打开来源' : entry.target.kind === 'plan' ? '打开计划' : '打开来源'}
                      </Button>
                    ) : null}
                    {entry.category === 'decision' ? (
                      <Button
                        variant="ghost"
                        className="cwl-studio-action"
                        testId={`studio-memory-${entry.entryId}`}
                        onClick={() => openCoworkPanel('memory')}
                      >
                        项目记忆
                      </Button>
                    ) : null}
                    {entry.removable && asset !== undefined ? (
                      <>
                        <Button
                          variant="ghost"
                          className="cwl-studio-action"
                          testId={`studio-open-${entry.entryId}`}
                          onClick={() => openEntry(entry)}
                        >
                          {entry.category === 'output'
                            ? '预览'
                            : asset.source === 'link' ? '打开' : '查看'}
                        </Button>
                        {entry.category === 'output' ? (
                          <Button
                            variant="ghost"
                            className="cwl-studio-action"
                            testId={`studio-download-${entry.entryId}`}
                            onClick={() => window.open(asset.location, '_blank', 'noopener,noreferrer')}
                          >
                            下载
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            className="cwl-studio-action"
                            testId={`studio-edit-open-${entry.entryId}`}
                            onClick={() => startEdit(asset)}
                          >
                            编辑
                          </Button>
                        )}
                        {isDeleting ? (
                          <>
                            <Button
                              variant="ghost"
                              className="cwl-studio-action cwl-studio-danger"
                              testId={`studio-delete-confirm-${entry.entryId}`}
                              disabled={busy}
                              onClick={() => removeAsset(asset.assetId)}
                            >
                              确认删除
                            </Button>
                            <Button
                              variant="ghost"
                              className="cwl-studio-action"
                              testId={`studio-delete-cancel-${entry.entryId}`}
                              onClick={() => setDeleteId(null)}
                            >
                              取消
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="ghost"
                            className="cwl-studio-action cwl-studio-danger"
                            testId={`studio-delete-${entry.entryId}`}
                            onClick={() => setDeleteId(entry.entryId)}
                          >
                            删除
                          </Button>
                        )}
                      </>
                    ) : null}
                  </div>
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {preview === null ? null : (
        <div className="cwl-studio-preview" role="dialog" aria-label="资料预览" data-testid="studio-preview">
          <div className="cwl-studio-preview-head">
            <span className="cwl-studio-preview-title">{preview.title}</span>
            <Button
              variant="ghost"
              className="cwl-studio-action"
              testId="studio-preview-close"
              onClick={() => setPreviewId(null)}
            >
              关闭
            </Button>
          </div>
          <p className="cwl-studio-preview-location">{preview.location}</p>
          <p className="cwl-studio-preview-note">原型不读取文件内容；迁回宿主后在这里打开源文件。</p>
        </div>
      )}

      <footer className="cwl-studio-foot" data-testid="studio-dropzone">
        拖文件到这里即可上传为未绑定资料；规划器拆任务时可把它列入任务契约的输入。
      </footer>
    </section>
  )
}
