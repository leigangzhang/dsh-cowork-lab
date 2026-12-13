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
import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type DragEvent,
  type FormEvent,
  type ReactElement,
  type SetStateAction,
} from 'react'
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
import { AddAssetDialog } from './add-asset-dialog.tsx'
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

interface StudioHeaderModel {
  readonly view: StudioView
  readonly formOpen: boolean
  readonly entryCount: number
  readonly linkedCount: number
  readonly onView: (view: StudioView) => void
  readonly onOpenForm: () => void
}

function renderStudioHeader(model: StudioHeaderModel): ReactElement {
  return (
    <header className="cwl-studio-head">
      <div className="cwl-studio-heading">
        <h2 className="cwl-studio-title">Artifact 工作室</h2>
        <span className="cwl-studio-count" data-testid="studio-count">
          {model.entryCount} 项 · {model.linkedCount} 项关联会话
        </span>
      </div>
      <div className="cwl-studio-tools">
        <div className="cwl-studio-viewtoggle" role="group" aria-label="视图">
          {VIEWS.map((entry) => (
            <Button
              key={entry.id}
              variant="ghost"
              className="cwl-studio-viewbtn"
              testId={`studio-view-${entry.id}`}
              ariaPressed={model.view === entry.id}
              onClick={() => model.onView(entry.id)}
            >
              {entry.label}
            </Button>
          ))}
        </div>
        <Button
          variant="primary"
          className="cwl-btn cwl-studio-add"
          testId="studio-add-open"
          ariaExpanded={model.formOpen}
          onClick={model.onOpenForm}
        >
          + 添加资料
        </Button>
      </div>
    </header>
  )
}

interface StudioFilterBarModel {
  readonly category: CategoryFilter
  readonly counts: ReadonlyMap<string, number>
  readonly entryCount: number
  readonly query: string
  readonly onCategory: (category: CategoryFilter) => void
  readonly onQuery: (query: string) => void
}

function renderStudioFilterBar(model: StudioFilterBarModel): ReactElement {
  return (
    <div className="cwl-studio-filterbar">
      <div className="cwl-studio-chips" role="group" aria-label="类别" data-testid="studio-category-filter">
        {CATEGORY_FILTERS.map((entry) => (
          <Button
            key={entry.id}
            variant="ghost"
            className="cwl-studio-chip"
            testId={`studio-category-${entry.id}`}
            ariaPressed={model.category === entry.id}
            onClick={() => model.onCategory(entry.id)}
          >
            <span>
              {entry.label}{' '}
              <span className="cwl-studio-chip-count">
                {entry.id === 'all' ? model.entryCount : model.counts.get(entry.id) ?? 0}
              </span>
            </span>
          </Button>
        ))}
      </div>
      <Input
        label="按名称或文件名搜索"
        value={model.query}
        onValue={model.onQuery}
        className="cwl-studio-search"
        testId="studio-search"
        placeholder="搜索文件名"
      />
    </div>
  )
}

interface StudioCardModel {
  readonly assets: LiveStudioSnapshot['assets']
  readonly viewById: ReadonlyMap<string, WorkItemView>
  readonly view: StudioView
  readonly utcOffsetMinutes: number
  readonly editId: string | null
  readonly editRole: 'input' | 'output'
  readonly editTitle: string
  readonly editLocation: string
  readonly editError: string | null
  readonly deleteId: string | null
  readonly busy: boolean
  readonly onSaveEdit: (event: FormEvent<HTMLFormElement>) => void
  readonly onEditRole: (role: 'input' | 'output') => void
  readonly onEditTitle: (value: string) => void
  readonly onEditLocation: (value: string) => void
  readonly onCancelEdit: () => void
  readonly onOpenEntry: (entry: StudioEntry) => void
  readonly onStartEdit: (asset: StudioAsset) => void
  readonly onRemoveAsset: (assetId: string) => void
  readonly onDelete: (entryId: string) => void
  readonly onDeleteCancel: () => void
}

function renderStudioCard(entry: StudioEntry, model: StudioCardModel): ReactElement {
  const asset = entry.target.kind === 'asset' ? model.assets.assets.get(entry.target.assetId) : undefined
  const itemView = entry.target.kind === 'work-item' ? model.viewById.get(entry.target.workItemId) : undefined
  const isDeleting = model.deleteId === entry.entryId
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
        {model.view === 'grid'
          ? <Thumbnail entry={entry} view={itemView} asset={asset} />
          : <TypeIcon entry={entry} view={itemView} asset={asset} />}
      </div>
      <div className="cwl-studio-card-body">
        <div className="cwl-studio-card-meta">
          <Chip className="cwl-chip" tone={chipTone}>
            {CATEGORY_LABEL[entry.category]} · {entry.subtype}
          </Chip>
          <time className="cwl-studio-time" dateTime={entry.at}>
            {formatClock(entry.at, model.utcOffsetMinutes)}
          </time>
        </div>
        {asset !== undefined && model.editId === asset.assetId ? (
          renderStudioEditForm(entry, model)
        ) : (
          renderStudioCardSummary(entry, asset, itemView, model, isDeleting)
        )}
      </div>
    </article>
  )
}

function renderStudioEditForm(entry: StudioEntry, model: StudioCardModel): ReactElement {
  return (
    <form
      className="cwl-studio-form cwl-studio-edit"
      data-testid={`studio-edit-${entry.entryId}`}
      onSubmit={model.onSaveEdit}
    >
      <div className="cwl-studio-segments" role="group" aria-label="资料角色">
        {(['input', 'output'] as const).map((role) => (
          <Button
            key={role}
            variant="ghost"
            className="cwl-studio-segment"
            testId={`studio-edit-role-${role}`}
            ariaPressed={model.editRole === role}
            onClick={() => model.onEditRole(role)}
          >
            {role === 'input' ? '输入' : '输出'}
          </Button>
        ))}
      </div>
      <label className="cwl-studio-field">
        <span>标题</span>
        <Input
          label="资料标题"
          value={model.editTitle}
          onValue={model.onEditTitle}
          className="cwl-input"
          testId="studio-edit-title"
        />
      </label>
      <label className="cwl-studio-field">
        <span>地址</span>
        <Input
          label="资料地址"
          value={model.editLocation}
          onValue={model.onEditLocation}
          className="cwl-input"
          testId="studio-edit-location"
        />
      </label>
      {model.editError === null ? null : (
        <p className="cwl-studio-error" role="alert" data-testid="studio-edit-error">{model.editError}</p>
      )}
      <div className="cwl-studio-form-actions">
        <Button variant="primary" className="cwl-btn" type="submit" testId="studio-edit-save" disabled={model.busy}>
          保存
        </Button>
        <Button variant="ghost" className="cwl-btn" testId="studio-edit-cancel" onClick={model.onCancelEdit}>
          取消
        </Button>
      </div>
    </form>
  )
}

function renderStudioCardSummary(
  entry: StudioEntry,
  asset: StudioAsset | undefined,
  itemView: WorkItemView | undefined,
  model: StudioCardModel,
  isDeleting: boolean,
): ReactElement {
  return (
    <>
      <h3 className="cwl-studio-card-title" title={entry.title}>{entry.title}</h3>
      <p className="cwl-studio-card-subtitle" title={entry.subtitle}>{entry.subtitle}</p>
      <div className="cwl-studio-actions">
        {renderStudioPrimaryActions(entry, itemView, model)}
        {renderStudioRemovableActions(entry, asset, model, isDeleting)}
      </div>
    </>
  )
}

function openReportSource(entry: StudioEntry, openEntry: (entry: StudioEntry) => void): void {
  if (entry.subtype === '评审' && entry.sessionId !== null) {
    openCoworkPanel('topics')
    return
  }
  openEntry(entry)
}

function renderStudioPrimaryActions(
  entry: StudioEntry,
  itemView: WorkItemView | undefined,
  model: StudioCardModel,
): ReactElement {
  return (
    <>
      {entry.category === 'work-item' || entry.category === 'report' || entry.category === 'decision' ? (
        <Button
          variant="ghost"
          className="cwl-studio-action"
          testId={`studio-open-${entry.entryId}`}
          onClick={() => model.onOpenEntry(entry)}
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
          onClick={() => openReportSource(entry, model.onOpenEntry)}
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
    </>
  )
}

function renderStudioRemovableActions(
  entry: StudioEntry,
  asset: StudioAsset | undefined,
  model: StudioCardModel,
  isDeleting: boolean,
): ReactElement | null {
  if (!entry.removable || asset === undefined) return null
  return (
    <>
      <Button
        variant="ghost"
        className="cwl-studio-action"
        testId={`studio-open-${entry.entryId}`}
        onClick={() => model.onOpenEntry(entry)}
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
          onClick={() => model.onStartEdit(asset)}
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
            disabled={model.busy}
            onClick={() => model.onRemoveAsset(asset.assetId)}
          >
            确认删除
          </Button>
          <Button
            variant="ghost"
            className="cwl-studio-action"
            testId={`studio-delete-cancel-${entry.entryId}`}
            onClick={model.onDeleteCancel}
          >
            取消
          </Button>
        </>
      ) : (
        <Button
          variant="ghost"
          className="cwl-studio-action cwl-studio-danger"
          testId={`studio-delete-${entry.entryId}`}
          onClick={() => model.onDelete(entry.entryId)}
        >
          删除
        </Button>
      )}
    </>
  )
}

interface StudioStageModel {
  readonly loading: boolean
  readonly filtered: readonly StudioEntry[]
  readonly emptyText: string
  readonly view: StudioView
  readonly card: StudioCardModel
}

function renderStudioStage(model: StudioStageModel): ReactElement {
  if (model.loading) {
    return (
      <div className="cwl-studio-stage">
        <EmptyState className="cwl-empty" role="status" testId="studio-loading">
          正在读取工作室…
        </EmptyState>
      </div>
    )
  }
  if (model.filtered.length === 0) {
    return (
      <div className="cwl-studio-stage">
        <EmptyState className="cwl-empty" role="status" testId="studio-empty">
          <span className="cwl-studio-empty-text">{model.emptyText}</span>
        </EmptyState>
      </div>
    )
  }
  return (
    <div className={model.view === 'grid' ? 'cwl-studio-grid' : 'cwl-studio-list'} data-testid="studio-entries">
      {model.filtered.map((entry) => renderStudioCard(entry, model.card))}
    </div>
  )
}

function renderStudioPreview(preview: StudioAsset | null, onClose: () => void): ReactElement | null {
  if (preview === null) return null
  return (
    <div className="cwl-studio-preview" role="dialog" aria-label="资料预览" data-testid="studio-preview">
      <div className="cwl-studio-preview-head">
        <span className="cwl-studio-preview-title">{preview.title}</span>
        <Button
          variant="ghost"
          className="cwl-studio-action"
          testId="studio-preview-close"
          onClick={onClose}
        >
          关闭
        </Button>
      </div>
      <p className="cwl-studio-preview-location">{preview.location}</p>
      <p className="cwl-studio-preview-note">原型不读取文件内容；迁回宿主后在这里打开源文件。</p>
    </div>
  )
}

interface StudioShellState {
  readonly snapshot: LiveStudioSnapshot | null
  readonly setSnapshot: Dispatch<SetStateAction<LiveStudioSnapshot | null>>
  readonly category: CategoryFilter
  readonly setCategory: Dispatch<SetStateAction<CategoryFilter>>
  readonly view: StudioView
  readonly setView: Dispatch<SetStateAction<StudioView>>
  readonly query: string
  readonly setQuery: Dispatch<SetStateAction<string>>
  readonly refresh: number
  readonly setRefresh: Dispatch<SetStateAction<number>>
  readonly formOpen: boolean
  readonly setFormOpen: Dispatch<SetStateAction<boolean>>
  readonly actionError: string | null
  readonly setActionError: Dispatch<SetStateAction<string | null>>
}

function useStudioShellState(): StudioShellState {
  const [snapshot, setSnapshot] = useState<LiveStudioSnapshot | null>(null)
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [view, setView] = useState<StudioView>('grid')
  const [query, setQuery] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  return {
    snapshot,
    setSnapshot,
    category,
    setCategory,
    view,
    setView,
    query,
    setQuery,
    refresh,
    setRefresh,
    formOpen,
    setFormOpen,
    actionError,
    setActionError,
  }
}

interface StudioEditState {
  readonly busy: boolean
  readonly setBusy: Dispatch<SetStateAction<boolean>>
  readonly dragging: boolean
  readonly setDragging: Dispatch<SetStateAction<boolean>>
  readonly deleteId: string | null
  readonly setDeleteId: Dispatch<SetStateAction<string | null>>
  readonly editId: string | null
  readonly setEditId: Dispatch<SetStateAction<string | null>>
  readonly editRole: 'input' | 'output'
  readonly setEditRole: Dispatch<SetStateAction<'input' | 'output'>>
  readonly editTitle: string
  readonly setEditTitle: Dispatch<SetStateAction<string>>
  readonly editLocation: string
  readonly setEditLocation: Dispatch<SetStateAction<string>>
  readonly editError: string | null
  readonly setEditError: Dispatch<SetStateAction<string | null>>
  readonly previewId: string | null
  readonly setPreviewId: Dispatch<SetStateAction<string | null>>
}

function useStudioEditState(): StudioEditState {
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
  return {
    busy,
    setBusy,
    dragging,
    setDragging,
    deleteId,
    setDeleteId,
    editId,
    setEditId,
    editRole,
    setEditRole,
    editTitle,
    setEditTitle,
    editLocation,
    setEditLocation,
    editError,
    setEditError,
    previewId,
    setPreviewId,
  }
}

interface StudioSnapshotView {
  readonly entries: readonly StudioEntry[]
  readonly assets: LiveStudioSnapshot['assets']
  readonly viewById: ReadonlyMap<string, WorkItemView>
  readonly counts: ReadonlyMap<string, number>
  readonly filtered: readonly StudioEntry[]
}

function useStudioSnapshotView(
  live: LiveCore | null,
  seq: number,
  forceEmpty: boolean,
  snapshot: LiveStudioSnapshot | null,
  setSnapshot: Dispatch<SetStateAction<LiveStudioSnapshot | null>>,
  refresh: number,
  category: CategoryFilter,
  query: string,
): StudioSnapshotView {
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
      if (needle === '') return true
      const asset = entry.target.kind === 'asset' ? assets.assets.get(entry.target.assetId) : undefined
      const itemView = entry.target.kind === 'work-item' ? viewById.get(entry.target.workItemId) : undefined
      return `${entry.title}\n${fileNameOf(itemView, asset)}`.toLowerCase().includes(needle)
    })
  }, [entries, category, query, assets, viewById])

  return { entries, assets, viewById, counts, filtered }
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
  const shell = useStudioShellState()
  const editor = useStudioEditState()
  const snapshotView = useStudioSnapshotView(
    live,
    seq,
    forceEmpty,
    shell.snapshot,
    shell.setSnapshot,
    shell.refresh,
    shell.category,
    shell.query,
  )
  const {
    category,
    view,
    query,
    formOpen,
    actionError,
    setCategory,
    setView,
    setQuery,
    setRefresh,
    setFormOpen,
    setActionError,
  } = shell
  const {
    busy,
    dragging,
    deleteId,
    editId,
    editRole,
    editTitle,
    editLocation,
    editError,
    previewId,
    setBusy,
    setDragging,
    setDeleteId,
    setEditId,
    setEditRole,
    setEditTitle,
    setEditLocation,
    setEditError,
    setPreviewId,
  } = editor
  const { entries, assets, viewById, counts, filtered } = snapshotView

  const linkedCount = entries.filter((entry) => entry.linked).length
  const loading = live !== null && shell.snapshot === null && !forceEmpty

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
    : '没有符合筛选条件的条目。换个类别或搜索词试试。'

  const preview = previewId === null ? null : assets.assets.get(previewId) ?? null

  const cardModel: StudioCardModel = {
    assets,
    viewById,
    view,
    utcOffsetMinutes,
    editId,
    editRole,
    editTitle,
    editLocation,
    editError,
    deleteId,
    busy,
    onSaveEdit: saveEdit,
    onEditRole: setEditRole,
    onEditTitle: setEditTitle,
    onEditLocation: setEditLocation,
    onCancelEdit: () => setEditId(null),
    onOpenEntry: openEntry,
    onStartEdit: startEdit,
    onRemoveAsset: removeAsset,
    onDelete: setDeleteId,
    onDeleteCancel: () => setDeleteId(null),
  }

  return (
    <section
      className="cwl-studio"
      data-testid="artifact-studio"
      aria-label="Artifact 工作室"
      data-view={view}
      data-category={category}
      data-dragging={dragging ? 'true' : 'false'}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={dropFiles}
    >
      {renderStudioHeader({
        view,
        formOpen,
        entryCount: entries.length,
        linkedCount,
        onView: setView,
        onOpenForm: () => setFormOpen(true),
      })}

      {formOpen && live !== null ? (
        <AddAssetDialog
          onClose={() => setFormOpen(false)}
          errorText={studioErrorMessage}
          onAdd={async (asset) => {
            await live.studioCommands.addAsset({ ...asset, sessionId: null, taskId: null })
            reload()
          }}
        />
      ) : null}

      {actionError === null ? null : (
        <p className="cwl-studio-error" data-testid="studio-alert" role="alert">{actionError}</p>
      )}

      {renderStudioFilterBar({
        category,
        counts,
        entryCount: entries.length,
        query,
        onCategory: setCategory,
        onQuery: setQuery,
      })}

      {renderStudioStage({ loading, filtered, emptyText, view, card: cardModel })}

      {renderStudioPreview(preview, () => setPreviewId(null))}

      <footer className="cwl-studio-foot" data-testid="studio-dropzone">
        拖文件到这里即可上传为未绑定资料；规划器拆任务时可把它列入任务契约的输入。
      </footer>
    </section>
  )
}
