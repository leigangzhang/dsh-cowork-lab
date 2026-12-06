/**
 * Artifact 工作室（P6，T-0041）：Cowork 面板「工作项」标签里的按计划分组卡片网格。
 *
 * - 卡片：缩略图（markdown 前几行文字 / diagram 用 Pele / canvas 用元素包围盒）+ 标题 + 种类 +
 *   所属任务 + 「N 条批注 · M 条待处理建议」+ 更新时间。
 * - 筛选：全部 / 文档 / 图表 / 画布；只看有待处理建议的。
 * - 点卡片复用 host-sim 的 openWorkItem，在右侧栏打开同一 workItemId 的标签。
 * - 数据来自 live.workItemViews()（live.ts 新增的投影读接口），收到任意项目事件后按 seq 重读。
 */
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { render as renderDiagram } from 'pele'
import type { Plan, Task, WorkItemKind, WorkItemView } from '../../../src/protocol/index.ts'
import { parseCanvasScene, type CanvasScene } from '../../../src/core/index.ts'
import { openWorkItem } from '../host/host-sim.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { DEFAULT_RUN_PARAMS } from '../../../src/protocol/index.ts'
import type { LiveCore } from './live.ts'
import { formatClock } from './plan-view-data.ts'

const KIND_LABEL: Readonly<Record<WorkItemKind, string>> = {
  markdown: '文档',
  diagram: '图表',
  canvas: '画布',
}

const KIND_TONE: Readonly<Record<WorkItemKind, 'neutral' | 'accent' | 'model'>> = {
  markdown: 'neutral',
  diagram: 'accent',
  canvas: 'model',
}

const STUDIO_KINDS = [
  { id: 'all', label: '全部' },
  { id: 'markdown', label: '文档' },
  { id: 'diagram', label: '图表' },
  { id: 'canvas', label: '画布' },
] as const
type StudioKind = (typeof STUDIO_KINDS)[number]['id']

function pendingCount(view: WorkItemView): number {
  return view.suggestions.filter((suggestion) => suggestion.status === 'open').length
    + view.elementSuggestions.filter((suggestion) => suggestion.status === 'open').length
}

/** markdown 缩略图：去掉常见行首标记，取前 6 行非空文字。 */
function markdownSnippet(text: string): string {
  return text
    .split('\n')
    .map((line) => line
      .replace(/^#{1,6}\s+/, '')
      .replace(/^[-*+]\s+/, '')
      .replace(/^>\s?/, '')
      .replace(/`/g, ''))
    .filter((line) => line.trim() !== '')
    .slice(0, 6)
    .join('\n')
}

function idPrefixOf(workItemId: string): string {
  const safe = workItemId.replace(/[^A-Za-z0-9_-]/g, '')
  return `cwl-studio-${safe === '' ? 'item' : safe}`
}

/** Pele 的渲染结果只在缩略图里用；失败时回退到源码前几行。 */
function diagramThumbnail(text: string, workItemId: string): string | null {
  try {
    return renderDiagram(text, { links: false, images: false, idPrefix: idPrefixOf(workItemId) }).svg
  } catch {
    return null
  }
}

interface MiniShape {
  readonly kind: 'rect' | 'ellipse'
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

interface MiniLabel {
  readonly x: number
  readonly y: number
  readonly text: string
}

interface MiniCanvas {
  readonly viewBox: string
  readonly shapes: readonly MiniShape[]
  readonly labels: readonly MiniLabel[]
}

function numberField(element: { readonly [key: string]: unknown }, key: string): number | null {
  const value = element[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** 与 T-0040 的 canvas-view 缩略图同一套包围盒规则；那边没有导出，这里保持最小副本。 */
function canvasMiniature(scene: CanvasScene): MiniCanvas {
  const shapes: MiniShape[] = []
  const labels: MiniLabel[] = []
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const element of scene.elements) {
    const x = numberField(element, 'x')
    const y = numberField(element, 'y')
    const width = numberField(element, 'width')
    const height = numberField(element, 'height')
    if (x === null || y === null || width === null || height === null) continue
    const box = { x, y, width: Math.abs(width), height: Math.abs(height) }
    shapes.push({ kind: element['type'] === 'ellipse' ? 'ellipse' : 'rect', ...box })
    minX = Math.min(minX, box.x)
    minY = Math.min(minY, box.y)
    maxX = Math.max(maxX, box.x + box.width)
    maxY = Math.max(maxY, box.y + box.height)
    const text = element['text']
    if (typeof text === 'string' && text !== '') {
      labels.push({ x: box.x + 4, y: box.y + Math.min(box.height, 20), text: text.slice(0, 24) })
    }
  }
  if (shapes.length === 0) return { viewBox: '0 0 320 200', shapes: [], labels: [] }
  const padding = 16
  return {
    viewBox: `${minX - padding} ${minY - padding} ${Math.max(1, maxX - minX + padding * 2)} ${Math.max(1, maxY - minY + padding * 2)}`,
    shapes,
    labels,
  }
}

function CanvasMiniature({ model }: { readonly model: MiniCanvas }): ReactElement {
  return (
    <svg viewBox={model.viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label="画布缩略图">
      {model.shapes.map((shape, index) => shape.kind === 'ellipse' ? (
        <ellipse
          key={`shape-${index}`}
          cx={shape.x + shape.width / 2}
          cy={shape.y + shape.height / 2}
          rx={shape.width / 2}
          ry={shape.height / 2}
          fill="var(--cwk-surfaceMuted)"
          stroke="var(--cwk-soft)"
          strokeWidth={2}
        />
      ) : (
        <rect
          key={`shape-${index}`}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={8}
          fill="var(--cwk-surfaceMuted)"
          stroke="var(--cwk-soft)"
          strokeWidth={2}
        />
      ))}
      {model.labels.map((label, index) => (
        <text key={`label-${index}`} x={label.x} y={label.y} fill="var(--cwk-ink)" fontSize={20}>
          {label.text}
        </text>
      ))}
    </svg>
  )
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
    return scene === null ? null : canvasMiniature(scene)
  }, [item.kind, item.text])

  if (item.kind === 'diagram') {
    return diagram === null ? (
      <pre className="cwl-studio-md">{markdownSnippet(item.text)}</pre>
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
  return <pre className="cwl-studio-md">{markdownSnippet(item.text)}</pre>
}

export interface ArtifactStudioProps {
  /** null：没有 live 核心（?demo=p1 / p2 或空壳）。 */
  readonly live: LiveCore | null
  /** live 投影的 seq；任意项目事件后变化，用来重读工作项列表。 */
  readonly seq: number
  readonly plans: readonly Plan[]
  readonly tasks: readonly Task[]
  /** 演示 / 截图用：强制空状态。 */
  readonly forceEmpty?: boolean
  readonly utcOffsetMinutes?: number
}

export function ArtifactStudio({
  live,
  seq,
  plans,
  tasks,
  forceEmpty = false,
  utcOffsetMinutes = DEFAULT_RUN_PARAMS.utcOffsetMinutes,
}: ArtifactStudioProps): ReactElement {
  const [views, setViews] = useState<readonly WorkItemView[] | null>(null)
  const [kind, setKind] = useState<StudioKind>('all')
  const [pendingOnly, setPendingOnly] = useState(false)

  useEffect(() => {
    if (live === null) {
      setViews([])
      return undefined
    }
    let alive = true
    void live.workItemViews().then(
      (loaded) => {
        if (alive) setViews(loaded)
      },
      (reason: unknown) => {
        console.error('工作项列表读取失败', reason)
        if (alive) setViews([])
      },
    )
    return () => {
      alive = false
    }
  }, [live, seq])

  const taskTitles = useMemo(() => new Map(tasks.map((task) => [task.taskId, task.title])), [tasks])

  const filtered = useMemo(() => {
    if (views === null) return []
    return views.filter((view) => (
      (kind === 'all' || view.item.kind === kind)
      && (!pendingOnly || pendingCount(view) > 0)
    ))
  }, [views, kind, pendingOnly])

  const groups = useMemo(() => {
    const byPlan = new Map<string, WorkItemView[]>()
    for (const view of filtered) {
      const planId = view.item.planId ?? 'manual'
      const list = byPlan.get(planId)
      if (list === undefined) byPlan.set(planId, [view])
      else list.push(view)
    }
    const ordered: { planId: string; title: string; items: WorkItemView[] }[] = []
    for (const plan of plans) {
      const items = byPlan.get(plan.planId)
      if (items === undefined) continue
      byPlan.delete(plan.planId)
      ordered.push({ planId: plan.planId, title: plan.goal, items })
    }
    for (const [planId, items] of byPlan) {
      ordered.push({ planId, title: planId === 'manual' ? '手动打开' : planId, items })
    }
    return ordered
  }, [filtered, plans])

  const empty = forceEmpty || (views !== null && filtered.length === 0)
  const emptyText = views === null
    ? '正在读取工作项…'
    : forceEmpty || views.length === 0
      ? '还没有工作项。主题产出文档、图表或画布后，会出现在这里。'
      : '没有符合筛选条件的工作项。换个种类，或关掉只看有待处理的。'

  return (
    <section className="cwl-studio" data-testid="artifact-studio" data-kind={kind} data-pending-only={pendingOnly ? 'true' : 'false'}>
      <header className="cwl-studio-head">
        <h2 className="cwl-studio-title">Artifact 工作室</h2>
        <span className="cwl-studio-count">
          {forceEmpty ? 0 : views === null ? '—' : views.length} 个工作项
        </span>
      </header>
      <div className="cwl-studio-filterbar">
        <div className="cwl-studio-kinds" role="group" aria-label="种类">
          {STUDIO_KINDS.map((entry) => (
            <Button
              key={entry.id}
              variant="ghost"
              className="cwl-studio-filter"
              testId={`studio-filter-${entry.id}`}
              ariaPressed={kind === entry.id}
              onClick={() => setKind(entry.id)}
            >
              {entry.label}
            </Button>
          ))}
        </div>
        <Button
          variant="ghost"
          className="cwl-studio-filter cwl-studio-pending"
          testId="studio-filter-pending"
          ariaPressed={pendingOnly}
          onClick={() => setPendingOnly((value) => !value)}
        >
          只看有待处理的
        </Button>
      </div>

      {empty ? (
        <EmptyState className="cwl-empty" role="status" testId="studio-empty">
          <span className="cwl-studio-empty-text">{emptyText}</span>
        </EmptyState>
      ) : (
        <div className="cwl-studio-groups" data-testid="studio-groups">
          {groups.map((group) => (
            <section className="cwl-studio-group" data-testid={`studio-group-${group.planId}`} key={group.planId}>
              <h3 className="cwl-studio-group-h">
                {group.title}
                <span className="cwl-studio-group-count">{group.items.length}</span>
              </h3>
              <div className="cwl-studio-grid">
                {group.items.map((view) => (
                  <Button
                    key={view.item.workItemId}
                    variant="ghost"
                    className="cwl-studio-card"
                    testId={`studio-card-${view.item.workItemId}`}
                    data={{ 'data-kind': view.item.kind }}
                    onClick={() => openWorkItem(view.item.workItemId, view.item.title)}
                  >
                    <span className="cwl-studio-thumb">
                      <StudioThumbnail view={view} />
                    </span>
                    <span className="cwl-studio-card-body">
                      <span className="cwl-studio-card-title" title={view.item.title}>{view.item.title}</span>
                      <span className="cwl-studio-card-meta">
                        <Chip className="cwl-chip" tone={KIND_TONE[view.item.kind]}>{KIND_LABEL[view.item.kind]}</Chip>
                        <span className="cwl-studio-task">
                          {view.item.taskId === null
                            ? '手动打开'
                            : taskTitles.get(view.item.taskId) ?? view.item.taskId}
                        </span>
                      </span>
                      <span className="cwl-studio-card-stats">
                        {view.threads.length} 条批注 · {pendingCount(view)} 条待处理建议
                      </span>
                      <span className="cwl-studio-card-time">
                        更新于 {formatClock(view.item.updatedAt, utcOffsetMinutes)}
                      </span>
                    </span>
                  </Button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}
