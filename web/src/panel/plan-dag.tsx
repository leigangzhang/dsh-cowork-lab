/**
 * DAG 视图（P3，按 PlanDag.dc.html 对齐）：React Flow 只当引擎（画布、平移缩放、边、键盘选中），
 * 泳道、节点、边与右侧详情栏的外观由我们的类与 --cwk-* / --cwl-* token 画；布局来自核心 dagLayout。
 *
 * - 泳道：每条 Feature 一行（含主题名），节点按 dagLayout 层级横向排布。
 * - 节点：148×64 卡片，左侧 16×16 状态图标，右侧两行（任务号 + 标题 / 状态与进度或耗时）。
 * - 选中节点：右侧详情栏展示开工、心跳、上下文、本任务 token、合并队列、依赖、写集合与底部入口。
 *   按 Escape 或点空白处取消选中。
 * - 补丁预览（P5）：头部「补丁 vN 预览」按钮切换；打开时显示补丁条并叠加增删改节点与边。
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import {
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type Viewport,
} from '@xyflow/react'
import { DEFAULT_RUN_PARAMS, type FeatureId, type IsoTime, type TaskStatus } from '../../../src/protocol/index.ts'
import { dagLayout, effectiveRunParams, taskEstimateMinutes, taskPredecessors, type TaskObservation } from '../../../src/core/index.ts'
import { openCoworkPanel, openWorkItem } from '../host/host-sim.ts'
import { patchOverlay, type NodeDiff } from './patch-preview.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import {
  formatClock,
  formatMinutes,
  formatTokens,
  taskListDisplay,
  taskRunning,
  TASK_STATUS_LABEL,
  type PlanViewData,
  type TaskListDisplay,
} from './plan-view-data.ts'

export interface PlanDagProps {
  readonly data: PlanViewData
  readonly onResolveInbox?: (itemId: string, actionId: string) => void
  readonly focusTaskId?: string | null
  readonly focusNonce?: number
  readonly onFocusInbox?: (itemId: string) => void
  readonly headerSlot?: HTMLDivElement | null
  /** 运行总览的紧凑模式：120×60 节点、96 高泳道、单行任务摘要条（Main 画板）。 */
  readonly compact?: boolean
}

const DIFF_LABEL: Readonly<Record<NodeDiff, string>> = { added: '补丁新增', changed: '补丁修改', removed: '补丁取消' }

function patchTitle(reason: string): string {
  const line = reason.split('\n')[0]?.trim() ?? ''
  return line === '' ? '未说明原因' : line
}

function relativeUpdate(at: IsoTime | null, now: IsoTime): string {
  if (at === null) return '—'
  const minutes = (Date.parse(now) - Date.parse(at)) / 60_000
  if (!Number.isFinite(minutes)) return '—'
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${Math.round(minutes)} 分钟前`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小时前`
  return `${Math.floor(minutes / (24 * 60))} 天前`
}

function progressPercent(obs: TaskObservation): number | null {
  if (obs.status === 'done') return 100
  if (obs.activeMinutes === null || obs.estimateMinutes <= 0) return null
  return Math.max(0, Math.min(100, Math.round((obs.activeMinutes / obs.estimateMinutes) * 100)))
}

const NODE_W = 148
const NODE_H = 64
const COL_STRIDE = 200
const NODE_X_OFFSET = 4
const LANE_TOP_PAD = 32
const LANE_BOTTOM_PAD = 16
const SUBROW_GAP = 12
const LANE_GAP = 8
const MIN_LANE_W = 756

/** 紧凑模式右侧详情栏的宽度与间距（同 plan-dag-styles.ts）。 */
const DETAIL_W = 260
const DETAIL_GAP = 16

/** 运行总览（Main 画板）的紧凑尺寸：120×60 节点、164 列距、96 高泳道、4px 泳道间距。 */
const COMPACT = {
  nodeW: 120,
  nodeH: 60,
  colStride: 164,
  xOffset: 8,
  laneTop: 26,
  laneBottom: 10,
  subrowGap: 12,
  laneGap: 4,
  minLaneW: 628,
} as const

type TaskNodeData = {
  readonly obs: TaskObservation
  readonly display: TaskListDisplay
  readonly metaText: string
  readonly progressPct: number | null
  readonly dim: boolean
  readonly diff: NodeDiff | null
  readonly critical: boolean
  readonly compact: boolean
  readonly current: boolean
}
type LaneNodeData = {
  readonly label: string
}
type TaskNode = Node<TaskNodeData, 'task'>
type LaneNode = Node<LaneNodeData, 'lane'>
type DagFlowNode = TaskNode | LaneNode

function StatusIcon({
  status,
  tone,
  size = 16,
}: {
  readonly status: TaskStatus
  readonly tone: TaskListDisplay['tone']
  readonly size?: number
}): ReactElement {
  if (status === 'done') {
    return (
      <svg className="cwl-dag-node-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="var(--cwl-dot-ok)" />
        <path d="M7 12.5l3 3 7-7" stroke="var(--cwk-surface)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </svg>
    )
  }
  if (tone === 'accent') {
    return (
      <svg className="cwl-dag-node-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="var(--cwl-selected)" strokeWidth="3" fill="none" />
        <path d="M12 3a9 9 0 0 1 9 9" stroke="var(--cwk-accent)" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    )
  }
  if (tone === 'danger' || tone === 'model') {
    return (
      <svg className="cwl-dag-node-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="var(--cwl-dot-danger)" />
        <path d="M12 7v6M12 16.5v.5" stroke="var(--cwk-surface)" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    )
  }
  if (tone === 'warn') {
    return (
      <svg className="cwl-dag-node-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="var(--cwl-dot-warn)" />
        <path d="M12 7v5l3 2" stroke="var(--cwk-surface)" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg className="cwl-dag-node-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="var(--cwl-dot-idle)" strokeWidth="2" strokeDasharray="3 3" fill="none" />
    </svg>
  )
}

function LaneNodeView({ data }: NodeProps<LaneNode>): ReactElement {
  return (
    <div className="cwl-dag-lane" aria-hidden="true">
      <div className="cwl-dag-lane-label">{data.label}</div>
    </div>
  )
}

function TaskNodeView({ data, selected }: NodeProps<TaskNode>): ReactElement {
  const { obs, display, metaText, progressPct } = data
  const isQueued = obs.status === 'pending' || obs.status === 'ready'
  const metaTone = data.diff !== null
    ? 'neutral'
    : display.running
      ? 'accent'
      : display.tone === 'danger'
        ? 'danger'
        : display.tone === 'warn'
          ? 'warn'
          : 'neutral'
  const barStyle: CSSProperties | undefined = display.running && progressPct !== null && data.diff === null
    ? {
        background: `linear-gradient(var(--cwk-accent), var(--cwk-accent)) left bottom / ${progressPct}% 3px no-repeat, var(--cwk-surface)`,
      }
    : undefined

  return (
    <div
      className="cwl-dag-node"
      style={barStyle}
      data-testid={`dag-node-${obs.taskId}`}
      data-status={obs.status}
      data-tone={display.tone}
      data-queued={isQueued ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-current={data.current ? 'true' : undefined}
      data-compact={data.compact ? 'true' : undefined}
      data-dim={data.dim ? 'true' : undefined}
      data-diff={data.diff ?? undefined}
      data-critical={data.critical ? 'true' : undefined}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} className="cwl-dag-handle" />
      <StatusIcon status={obs.status} tone={display.tone} size={data.compact ? 14 : 16} />
      <span className="cwl-dag-node-text">
        <span className="cwl-dag-node-title" title={`${obs.taskId} ${obs.title}`}>
          {obs.taskId} {obs.title}
        </span>
        <span className="cwl-dag-node-meta" data-tone={metaTone}>
          {metaText}
        </span>
      </span>
      <Handle type="source" position={Position.Right} isConnectable={false} className="cwl-dag-handle" />
    </div>
  )
}

const NODE_TYPES = { task: TaskNodeView, lane: LaneNodeView }

export function PlanDag({
  data,
  onResolveInbox,
  focusTaskId = null,
  focusNonce = 0,
  onFocusInbox,
  headerSlot = null,
  compact = false,
}: PlanDagProps): ReactElement {
  const nodeW = compact ? COMPACT.nodeW : NODE_W
  const nodeH = compact ? COMPACT.nodeH : NODE_H
  const colStride = compact ? COMPACT.colStride : COL_STRIDE
  const xOffset = compact ? COMPACT.xOffset : NODE_X_OFFSET
  const laneTop = compact ? COMPACT.laneTop : LANE_TOP_PAD
  const laneBottom = compact ? COMPACT.laneBottom : LANE_BOTTOM_PAD
  const subrowGap = compact ? COMPACT.subrowGap : SUBROW_GAP
  const laneGap = compact ? COMPACT.laneGap : LANE_GAP
  const minLaneW = compact ? COMPACT.minLaneW : MIN_LANE_W
  const nodeHandles = useMemo(() => [
    { type: 'target' as const, position: Position.Left, x: 0, y: nodeH / 2, width: 1, height: 1 },
    { type: 'source' as const, position: Position.Right, x: nodeW - 1, y: nodeH / 2, width: 1, height: 1 },
  ], [nodeH, nodeW])
  const [selected, setSelected] = useState<string | null>(null)
  const [previewOn, setPreviewOn] = useState(false)
  const [highlightCritical, setHighlightCritical] = useState(true)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 })
  const { proposal } = data

  useEffect(() => {
    if (focusNonce > 0 && focusTaskId !== null) setSelected(focusTaskId)
  }, [focusTaskId, focusNonce])

  const overlay = useMemo(
    () => (proposal === null ? null : patchOverlay(data.features, data.tasks, proposal)),
    [data.features, data.tasks, proposal],
  )
  const shown = previewOn && overlay !== null ? overlay : null
  const features = shown?.features ?? data.features
  const tasks = shown?.tasks ?? data.tasks
  const layout = useMemo(() => dagLayout({ features, tasks }), [features, tasks])
  const preds = useMemo(() => taskPredecessors({ features, tasks }), [features, tasks])
  const succs = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const task of tasks) {
      for (const pred of preds.get(task.taskId) ?? []) {
        const list = map.get(pred.taskId) ?? []
        list.push(task.taskId)
        map.set(pred.taskId, list)
      }
    }
    return map
  }, [preds, tasks])

  const criticalSet = useMemo(() => new Set(data.criticalPath), [data.criticalPath])
  const criticalEdges = useMemo(() => {
    const set = new Set<string>()
    for (let i = 0; i + 1 < data.criticalPath.length; i += 1) {
      set.add(`${data.criticalPath[i]}->${data.criticalPath[i + 1]}`)
    }
    return set
  }, [data.criticalPath])

  const observations = useMemo(() => {
    const map = new Map(data.observation.tasks.map((obs) => [obs.taskId, obs]))
    for (const task of tasks) {
      if (map.has(task.taskId)) continue
      map.set(task.taskId, {
        taskId: task.taskId,
        featureId: task.featureId,
        title: task.title,
        status: task.status,
        attempts: task.attempts,
        sessionId: null,
        topicId: null,
        dispatchedAt: null,
        finishedAt: null,
        lastProgressAt: null,
        activeMinutes: null,
        tokens: null,
        estimateTokens: task.contract.estimate.tokens,
        estimateMinutes: taskEstimateMinutes(task.contract.estimate),
      })
    }
    return map
  }, [data.observation, tasks])

  const runParams = useMemo(() => effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params, [data.plan])
  const utcOffset = runParams.utcOffsetMinutes
  // 紧凑模式默认选中合并队列第一个任务（Main 画板的 T2 摘要条），不靠 scene 改行为。
  const activeTaskId = !compact
    ? null
    : (data.timeline?.mergeQueue[0]
      ?? tasks.find((task) => taskRunning(task.status))?.taskId
      ?? null)
  const currentTaskId = selected ?? activeTaskId
  const current = currentTaskId === null ? null : (observations.get(currentTaskId) ?? null)

  const drawnEdges = useMemo(
    () => shown?.edges ?? layout.edges.map((edge) => ({ ...edge, diff: 'kept' as const })),
    [shown, layout.edges],
  )
  const linked = useMemo(() => {
    if (selected === null) return null
    const set = new Set<string>([selected])
    for (const edge of drawnEdges) {
      if (edge.from === selected) set.add(edge.to)
      if (edge.to === selected) set.add(edge.from)
    }
    return set
  }, [drawnEdges, selected])

  // 紧凑模式随容器变宽：列距与泳道拉开（节点与字号不变）；点了任务且放得下时，详情放右侧，否则放下方。
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const [bodyWidth, setBodyWidth] = useState(0)
  useEffect(() => {
    const element = bodyRef.current
    if (element === null || !compact) return
    const observer = new ResizeObserver(() => setBodyWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [compact])
  const baseGraphW = Math.max(minLaneW, layout.layers * colStride - (colStride - nodeW - xOffset * 2))
  const sideDetail = compact && selected !== null && bodyWidth >= baseGraphW + DETAIL_W + DETAIL_GAP
  const availableW = compact ? (sideDetail ? bodyWidth - DETAIL_W - DETAIL_GAP : bodyWidth) : 0
  // 只多出一点点（设计稿那个尺寸）时保持原样，空白超过 8% 才拉开。
  const roomW = availableW > baseGraphW * 1.08 ? availableW : baseGraphW
  const fitLaneW = Math.max(minLaneW, roomW)
  const fitColStride = !compact || layout.layers < 2
    ? colStride
    : Math.min(colStride * 1.8, Math.max(colStride, (roomW - nodeW - xOffset * 2) / (layout.layers - 1)))

  // 按 Feature 建泳道，每条泳道内按层级排布；同泳道同层级有多个任务时纵向展开。
  const { laneNodes, taskPositions, graphW, graphH } = useMemo(() => {
    const orderedFeatureIds: FeatureId[] = features.map((f) => f.featureId)
    const featureTitleById = new Map(features.map((f) => [f.featureId, f.title]))
    for (const node of layout.nodes) {
      if (!featureTitleById.has(node.featureId)) {
        orderedFeatureIds.push(node.featureId)
        featureTitleById.set(node.featureId, node.featureId)
      }
    }

    // 无前驱且所有后继都在第 2 层的根节点右移一列，贴近其后继并与同汇合点的兄弟前驱对齐。
    const layerByTask = new Map(layout.nodes.map((node) => [node.taskId, node.layer]))
    const colOf = (node: (typeof layout.nodes)[number]): number => {
      if (node.layer !== 0) return node.layer
      const next = succs.get(node.taskId) ?? []
      if (next.length === 0) return 0
      let minSuccLayer = Infinity
      for (const id of next) {
        const l = layerByTask.get(id)
        if (l !== undefined && l < minSuccLayer) minSuccLayer = l
      }
      return minSuccLayer === 2 ? 1 : 0
    }

    const cellsByFeature = new Map<FeatureId, Map<number, string[]>>()
    for (const fid of orderedFeatureIds) cellsByFeature.set(fid, new Map())
    for (const node of layout.nodes) {
      const byCol = cellsByFeature.get(node.featureId)!
      const col = colOf(node)
      const list = byCol.get(col) ?? []
      list.push(node.taskId)
      byCol.set(col, list)
    }

    const width = Math.max(fitLaneW, layout.layers * fitColStride - (fitColStride - nodeW - xOffset * 2))
    const lanes: LaneNode[] = []
    const positions = new Map<string, { x: number; y: number }>()
    let cursorY = 0

    for (const fid of orderedFeatureIds) {
      const byCol = cellsByFeature.get(fid)!
      let maxRows = 1
      for (const list of byCol.values()) {
        if (list.length > maxRows) maxRows = list.length
      }
      const laneH = laneTop + maxRows * nodeH + (maxRows - 1) * subrowGap + laneBottom
      const title = featureTitleById.get(fid) ?? fid
      const topic = data.topicByFeature.get(fid)
      const short = Array.from(title).slice(0, 2).join('')
      const label = topic === undefined
        ? title
        : compact
          ? `${short} · ${topic.title}`
          : `${title} · 主题「${topic.title}」`
      lanes.push({
        id: `lane-${fid}`,
        type: 'lane',
        position: { x: 0, y: cursorY },
        data: { label },
        width,
        height: laneH,
        draggable: false,
        selectable: false,
        focusable: false,
        connectable: false,
      })
      for (const [col, taskIds] of byCol.entries()) {
        taskIds.forEach((taskId, rowIndex) => {
          positions.set(taskId, {
            x: xOffset + col * fitColStride,
            y: cursorY + laneTop + rowIndex * (nodeH + subrowGap),
          })
        })
      }
      cursorY += laneH + laneGap
    }

    const totalH = Math.max(160, cursorY > 0 ? cursorY - laneGap : 0)
    return { laneNodes: lanes, taskPositions: positions, graphW: width, graphH: totalH }
  }, [features, layout.nodes, layout.layers, succs, data.topicByFeature, compact, fitLaneW, fitColStride, nodeW, nodeH, xOffset, laneTop, laneBottom, subrowGap, laneGap])

  const taskNodes: TaskNode[] = layout.nodes.flatMap((node) => {
    const obs = observations.get(node.taskId)
    const pos = taskPositions.get(node.taskId)
    if (obs === undefined || pos === undefined) return []
    const pendingInbox = data.pendingInboxByTask.get(node.taskId) ?? null
    const display = taskListDisplay(obs.status, pendingInbox)
    const diff = shown?.nodes.get(node.taskId) ?? null
    const pct = progressPercent(obs)
    let metaText: string
    if (diff !== null) {
      metaText = DIFF_LABEL[diff]
    } else if (obs.status === 'done') {
      metaText = compact ? display.label : `${display.label} · ${formatMinutes(obs.activeMinutes)}`
    } else if (display.running) {
      metaText = pct === null ? display.label : `${display.label} · ${pct}%`
    } else if (obs.status === 'suspect') {
      const suspectSince = data.topicByFeature.get(node.featureId)?.sessionStateSince
      const idleFrom = suspectSince ?? obs.lastProgressAt ?? pendingInbox?.createdAt ?? null
      const idleMin = idleFrom === null
        ? obs.activeMinutes
        : Math.max(0, Math.round((Date.parse(data.now) - Date.parse(idleFrom)) / 60_000))
      metaText = idleMin === null ? display.label : `${display.label}${compact ? ' ' : ' · '}${formatMinutes(idleMin)}`
    } else if (obs.status === 'pending' || obs.status === 'ready') {
      metaText = compact ? display.label : `${display.label} · 约 ${formatMinutes(obs.estimateMinutes)}`
    } else {
      metaText = display.label
    }

    const onCritical = highlightCritical && criticalSet.has(node.taskId)
    const dim = !compact && linked !== null && !linked.has(node.taskId)
    return [{
      id: node.taskId,
      type: 'task' as const,
      position: pos,
      data: {
        obs,
        display,
        metaText,
        progressPct: pct,
        dim,
        diff,
        critical: onCritical,
        compact,
        current: compact && node.taskId === currentTaskId,
      },
      width: nodeW,
      height: nodeH,
      handles: nodeHandles,
      selected: node.taskId === selected,
      draggable: false,
      connectable: false,
      ariaLabel: `${node.taskId} ${obs.title} ${TASK_STATUS_LABEL[obs.status]}`,
    }]
  })

  const nodes: DagFlowNode[] = [...laneNodes, ...taskNodes]

  const edges: Edge[] = drawnEdges.map((edge) => {
    const edgeKey = `${edge.from}->${edge.to}`
    const crit = highlightCritical && criticalEdges.has(edgeKey) && edge.diff === 'kept'
    const diff = edge.diff === 'kept' ? '' : ` cwl-dag-edge-${edge.diff}`
    const markerColor = edge.diff === 'added'
      ? 'var(--cwk-success)'
      : edge.diff === 'removed'
        ? 'var(--cwk-danger)'
        : crit
          ? 'var(--cwk-accent)'
          : 'var(--cwl-edge)'
    return {
      id: edgeKey,
      source: edge.from,
      target: edge.to,
      type: 'step',
      markerEnd: { type: MarkerType.ArrowClosed, width: compact ? 8 : 10, height: compact ? 8 : 10, color: markerColor },
      className: `cwl-dag-edge cwl-dag-edge-${edge.via}${diff}${crit ? ' cwl-dag-edge-critical' : ''}`,
      selectable: false,
      focusable: false,
    }
  })

  const baseHeight = Math.min(440, Math.max(160, graphH))
  const [narrowCanvas, setNarrowCanvas] = useState(false)
  const height = narrowCanvas ? Math.min(220, baseHeight) : baseHeight

  const fitGraph = useCallback((): void => {
    const element = canvasRef.current
    if (element === null) return
    const width = element.clientWidth
    if (width === 0) return
    const isNarrow = width < 380
    setNarrowCanvas(isNarrow)
    const viewH = isNarrow ? Math.min(220, baseHeight) : baseHeight
    const rawZoom = Math.min(1, width / graphW, viewH / graphH)
    const zoom = isNarrow ? Math.max(0.6, rawZoom) : rawZoom
    const x = graphW * zoom <= width ? (width - graphW * zoom) / 2 : 0
    const y = graphH * zoom <= viewH ? (viewH - graphH * zoom) / 2 : 0
    setViewport({ x, y, zoom })
  }, [graphW, graphH, baseHeight])

  useEffect(() => {
    const element = canvasRef.current
    if (element === null) return
    fitGraph()
    const observer = new ResizeObserver(fitGraph)
    observer.observe(element)
    return () => observer.disconnect()
  }, [fitGraph])

  const zoomBy = (delta: number): void => {
    setViewport((prev) => {
      const nextZoom = Math.min(1.5, Math.max(0.4, Math.round((prev.zoom + delta) * 100) / 100))
      const element = canvasRef.current
      if (element === null) return { ...prev, zoom: nextZoom }
      const cx = element.clientWidth / 2
      const cy = height / 2
      const ratio = nextZoom / prev.zoom
      return {
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
        zoom: nextZoom,
      }
    })
  }

  const currentTask = current === null ? null : (tasks.find((task) => task.taskId === current.taskId) ?? null)
  const currentWorkItem = currentTask?.workItemId ?? null
  const currentInbox = current === null ? null : (data.pendingInboxByTask.get(current.taskId) ?? null)
  const currentDisplay = current === null ? null : taskListDisplay(current.status, currentInbox)
  const currentTopic = current === null ? null : (data.topicByFeature.get(current.featureId) ?? null)
  const currentDiff = current === null ? null : (shown?.nodes.get(current.taskId) ?? null)
  const currentPreds = current === null ? [] : (preds.get(current.taskId) ?? []).map((p) => p.taskId)
  const currentSuccs = current === null ? [] : (succs.get(current.taskId) ?? [])
  const currentPct = current === null ? null : progressPercent(current)
  const mergeQueueIndex = current !== null && current.status === 'merge_ready'
    ? tasks.filter((t) => t.status === 'merge_ready').findIndex((t) => t.taskId === current.taskId)
    : -1

  const headerControls = (
    <div className="cwl-dag-controls" data-testid="dag-toolbar">
      <button
        type="button"
        className="cwl-dag-chip cwl-dag-chip-critical"
        data-testid="dag-critical-toggle"
        aria-pressed={highlightCritical}
        disabled={data.criticalPath.length === 0}
        onClick={() => setHighlightCritical((on) => !on)}
      >
        <span className="cwl-dag-crit-bar" aria-hidden="true" />
        <span data-testid="plan-critical-path">关键路径</span>
        {data.criticalPath.length === 0 ? null : (
          <span className="cwl-dag-crit-detail">
            {data.criticalPath.join(' → ')}
            {data.estimatedFinishAt === null ? '' : ` · 预计 ${formatClock(data.estimatedFinishAt, utcOffset)} 完成`}
          </span>
        )}
      </button>
      {proposal === null ? null : (
        <button
          type="button"
          className="cwl-dag-chip cwl-dag-chip-patch"
          data-testid="dag-patch-preview-toggle"
          aria-pressed={previewOn}
          onClick={() => setPreviewOn((on) => !on)}
        >
          补丁 v{proposal.patch.baseRev + 1} 预览
        </button>
      )}
      <div className="cwl-dag-zoom" role="group" aria-label="画布缩放">
        <button
          type="button"
          className="cwl-dag-zoom-btn"
          data-testid="dag-zoom-out"
          aria-label="缩小"
          disabled={viewport.zoom <= 0.4}
          onClick={() => zoomBy(-0.15)}
        >
          −
        </button>
        <span className="cwl-dag-zoom-pct" data-testid="dag-zoom-pct">
          {Math.round(viewport.zoom * 100)}%
        </span>
        <button
          type="button"
          className="cwl-dag-zoom-btn"
          data-testid="dag-zoom-in"
          aria-label="放大"
          disabled={viewport.zoom >= 1.5}
          onClick={() => zoomBy(0.15)}
        >
          +
        </button>
        <button
          type="button"
          className="cwl-dag-zoom-btn"
          data-testid="dag-zoom-fit"
          onClick={fitGraph}
        >
          适应
        </button>
      </div>
    </div>
  )

  const patchBar = !previewOn || proposal === null || overlay === null ? null : (
    <div className="cwl-dag-patch" data-testid="dag-patch" role="group" aria-label="待批准的补丁">
      <Chip className="cwl-chip" tone="warn">待批准</Chip>
      <span className="cwl-dag-patch-title" title={proposal.patch.reason}>补丁：{patchTitle(proposal.patch.reason)}</span>
      <span className="cwl-dag-patch-counts" data-testid="dag-patch-counts">
        新增 {overlay.counts.added} · 修改 {overlay.counts.changed} · 取消 {overlay.counts.removed}
      </span>
      <Button
        className="cwl-btn"
        variant="ghost"
        testId="dag-patch-toggle"
        ariaPressed={previewOn}
        onClick={() => setPreviewOn((on) => !on)}
      >
        隐藏预览
      </Button>
      {onResolveInbox === undefined ? null : (
        <>
          <Button
            className="cwl-btn"
            variant="secondary"
            testId="dag-patch-reject"
            onClick={() => onResolveInbox(proposal.inboxItemId, 'reject_patch')}
          >
            驳回
          </Button>
          <Button
            className="cwl-btn"
            variant="primary"
            testId="dag-patch-apply"
            onClick={() => onResolveInbox(proposal.inboxItemId, 'apply_patch')}
          >
            批准补丁
          </Button>
        </>
      )}
    </div>
  )

  if (layout.nodes.length === 0) {
    return (
      <div className="cwl-dag" data-testid="plan-dag">
        <p className="cwl-dag-hint">这个计划还没有任务。</p>
      </div>
    )
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape' && selected !== null) {
      event.stopPropagation()
      setSelected(null)
    }
  }

  const subtitle = current === null
    ? ''
    : currentTopic === null
      ? (criticalSet.has(current.taskId) ? '关键路径' : '')
      : [
          `主题「${currentTopic.title}」`,
          ...(currentTopic.resumeCount > 0 ? [`续 ${currentTopic.resumeCount}`] : []),
          ...(criticalSet.has(current.taskId) ? ['关键路径'] : []),
        ].reduce((acc, part, idx) => (idx === 0 ? part : idx === 1 ? `${acc}· ${part}` : `${acc} · ${part}`), '')

  const contextText = currentTopic !== null && currentTopic.contextTokens !== null && currentTopic.contextWindow !== null && currentTopic.contextWindow > 0
    ? `${Math.round((currentTopic.contextTokens / currentTopic.contextWindow) * 100)}% · 轮换线 ${Math.round(runParams.rotation.softTokens / 1000)}k`
    : '—'

  return (
    <div className="cwl-dag" data-testid="plan-dag" data-compact={compact ? 'true' : undefined} onKeyDown={onKeyDown}>
      {headerSlot !== null ? createPortal(headerControls, headerSlot) : headerControls}
      {patchBar}
      <div className="cwl-dag-body" ref={bodyRef} data-side={sideDetail ? 'true' : undefined}>
        <div className="cwl-dag-main">
          <div
            className="cwl-dag-canvas"
            style={compact ? { width: graphW, height } : { height }}
            data-testid="dag-canvas"
            ref={canvasRef}
          >
            <ReactFlow<DagFlowNode, Edge>
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable
              edgesFocusable={false}
              viewport={viewport}
              onViewportChange={setViewport}
              minZoom={0.4}
              maxZoom={1.5}
              zoomOnScroll={false}
              panOnScroll
              preventScrolling={false}
              proOptions={{ hideAttribution: true }}
              onNodeClick={(_event, node) => {
                if (node.type === 'task') setSelected(node.id)
              }}
              onPaneClick={() => setSelected(null)}
              onSelectionChange={({ nodes: picked }) => {
                const task = picked.find((n) => n.type === 'task')
                if (task !== undefined) setSelected(task.id)
              }}
            />
          </div>
          <div className="cwl-dag-legend" data-testid="dag-legend">
            {compact ? (
              <>
                <span className="cwl-dag-legend-item" data-tone="idle"><span className="cwl-dag-legend-dot" aria-hidden="true">●</span><span data-tone="ok">已完成</span></span>
                <span className="cwl-dag-legend-item" data-tone="run"><span className="cwl-dag-legend-dot" aria-hidden="true">◔</span>运行中</span>
                <span className="cwl-dag-legend-item" data-tone="danger"><span className="cwl-dag-legend-dot" aria-hidden="true">●</span>待审核</span>
                <span className="cwl-dag-legend-item" data-tone="warn"><span className="cwl-dag-legend-dot" aria-hidden="true">●</span>异常</span>
                <span className="cwl-dag-legend-item" data-tone="idle"><span className="cwl-dag-legend-dot" aria-hidden="true">◌</span>排队</span>
              </>
            ) : (
              <>
                <span className="cwl-dag-legend-item" data-tone="ok">
                  <svg className="cwl-dag-legend-svg" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" fill="var(--cwl-dot-ok)" />
                  </svg>
                  已完成
                </span>
                <span className="cwl-dag-legend-item" data-tone="run">
                  <svg className="cwl-dag-legend-svg" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" stroke="var(--cwk-accent)" strokeWidth="3" fill="none" />
                  </svg>
                  运行中
                </span>
                <span className="cwl-dag-legend-item" data-tone="danger">
                  <svg className="cwl-dag-legend-svg" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" fill="var(--cwl-dot-danger)" />
                  </svg>
                  待你审核
                </span>
                <span className="cwl-dag-legend-item" data-tone="warn">
                  <svg className="cwl-dag-legend-svg" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" fill="var(--cwl-dot-warn)" />
                  </svg>
                  异常
                </span>
                <span className="cwl-dag-legend-item" data-tone="idle">
                  <svg className="cwl-dag-legend-svg" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" stroke="var(--cwl-dot-idle)" strokeWidth="2" strokeDasharray="3 3" fill="none" />
                  </svg>
                  排队
                </span>
              </>
            )}
            <span className="cwl-dag-legend-note">
              {compact ? '行 = Feature，列 = 依赖层级' : '行 = Feature（一个主题），列 = 依赖层级'}
            </span>
          </div>
        </div>
        {compact && selected === null && current !== null && currentDisplay !== null ? (
          <div className="cwl-dag-summary" data-testid="dag-summary" aria-label="选中任务">
            <span className="cwl-dag-summary-title">{current.taskId} {current.title}</span>
            <span className="cwl-dag-summary-meta">
              {currentTopic === null ? '' : `主题「${currentTopic.title}」`}
              {currentTopic !== null && currentTopic.resumeCount > 0 ? `续 ${currentTopic.resumeCount} · ` : ''}
              心跳 {relativeUpdate(current.lastProgressAt, data.now)}
              {mergeQueueIndex >= 0 ? ` · 合并队列第 ${mergeQueueIndex + 1} 位` : ''}
            </span>
            <span className="cwl-dag-summary-links">
              <button
                type="button"
                className="cwl-dag-footer-link"
                data-testid="dag-open-session"
                disabled={current.sessionId === null}
                onClick={() => openCoworkPanel('topics')}
              >
                打开会话
              </button>
              {currentWorkItem === null ? null : (
                <button
                  type="button"
                  className="cwl-dag-footer-link"
                  data-testid="dag-open-work-item"
                  onClick={() => openWorkItem(currentWorkItem, current.title)}
                >
                  契约（工作项）
                </button>
              )}
            </span>
          </div>
        ) : current === null || currentDisplay === null ? (
          <aside className="cwl-dag-detail-pane" aria-label="选中任务">
            <p className="cwl-dag-hint" data-testid="dag-detail-empty">
              {shown === null
                ? '选中一个任务查看运行观测。实线是任务依赖，虚线是 Feature 依赖。'
                : '补丁预览：绿色是新增，黄色是修改，红色是取消的任务和删掉的依赖。批准前计划不变。'}
            </p>
          </aside>
        ) : (
          <aside className="cwl-dag-detail-pane" data-testid="dag-detail" aria-label="选中任务">
            <div className="cwl-dag-detail-h">
              <span className="cwl-dag-detail-title">{current.taskId} {current.title}</span>
              <span className="cwl-dag-status-chip" data-tone={currentDisplay.tone}>
                {currentDisplay.label}
              </span>
              {currentDiff === null ? null : (
                <span
                  className="cwl-dag-status-chip"
                  data-tone={currentDiff === 'removed' ? 'danger' : currentDiff === 'added' ? 'ok' : 'warn'}
                >
                  {DIFF_LABEL[currentDiff]}
                </span>
              )}
              <button
                type="button"
                className="cwl-dag-detail-close"
                data-testid="dag-detail-close"
                aria-label="关闭"
                title="关闭"
                onClick={() => setSelected(null)}
              >
                ×
              </button>
            </div>
            {subtitle !== '' ? (
              <div className="cwl-dag-detail-sub">{subtitle}</div>
            ) : null}
            {currentPct !== null ? (
              <div className="cwl-dag-progress-track">
                <div className="cwl-dag-progress-fill" style={{ width: `${currentPct}%` }} />
              </div>
            ) : null}
            <div className="cwl-dag-kvs">
              <div className="cwl-dag-kv">
                <span className="cwl-dag-kv-label">开工</span>
                <span className="cwl-dag-kv-val">
                  {current.dispatchedAt === null
                    ? '—'
                    : `${formatClock(current.dispatchedAt, utcOffset)} · 已用 ${formatMinutes(current.activeMinutes)} / 估 ${formatMinutes(current.estimateMinutes)}`}
                </span>
              </div>
              <div className="cwl-dag-kv">
                <span className="cwl-dag-kv-label">心跳</span>
                <span className="cwl-dag-kv-val">{relativeUpdate(current.lastProgressAt, data.now)}</span>
              </div>
              <div className="cwl-dag-kv">
                <span className="cwl-dag-kv-label">上下文</span>
                <span className="cwl-dag-kv-val">{contextText}</span>
              </div>
              <div className="cwl-dag-kv">
                <span className="cwl-dag-kv-label">本任务 token</span>
                <span className="cwl-dag-kv-val">
                  {formatTokens(current.tokens)} / {formatTokens(current.estimateTokens)}
                </span>
              </div>
              {mergeQueueIndex >= 0 ? (
                <div className="cwl-dag-kv">
                  <span className="cwl-dag-kv-label">合并队列</span>
                  <span className="cwl-dag-kv-val">
                    第 {mergeQueueIndex + 1} 位{currentTask?.contract.reviewPolicy === 'none' ? '' : ' · 评审已通过'}
                  </span>
                </div>
              ) : null}
            </div>
            <div className="cwl-dag-section-label">依赖</div>
            <div className="cwl-dag-deps">
              {currentPreds.length === 0 && currentSuccs.length === 0 ? (
                <span className="cwl-dag-hint">无</span>
              ) : (
                <>
                  {currentPreds.map((id) => (
                    <button key={`p-${id}`} type="button" className="cwl-dag-dep-chip" onClick={() => setSelected(id)}>
                      ← {id}
                    </button>
                  ))}
                  {currentSuccs.map((id) => (
                    <button key={`s-${id}`} type="button" className="cwl-dag-dep-chip" onClick={() => setSelected(id)}>
                      → {id}
                    </button>
                  ))}
                </>
              )}
            </div>
            {currentTask !== null && currentTask.contract.inScope.length > 0 ? (
              <>
                <div className="cwl-dag-section-label">写集合</div>
                <code className="cwl-dag-scope">
                  {currentTask.contract.inScope.map((scope, index) => (
                    <Fragment key={scope}>
                      {index > 0 ? <br /> : null}
                      {scope}
                    </Fragment>
                  ))}
                </code>
              </>
            ) : null}
            <div className="cwl-dag-kvs-extra">
              <div className="cwl-dag-kv">
                <span className="cwl-dag-kv-label">会话</span>
                <span className="cwl-dag-kv-val">{current.sessionId ?? '—'}</span>
              </div>
              <div className="cwl-dag-kv">
                <span className="cwl-dag-kv-label">完成</span>
                <span className="cwl-dag-kv-val">{formatClock(current.finishedAt, utcOffset)}</span>
              </div>
              <div className="cwl-dag-kv">
                <span className="cwl-dag-kv-label">派发</span>
                <span className="cwl-dag-kv-val">{current.attempts} 次</span>
              </div>
            </div>
            <div className="cwl-dag-footer-links">
              <button
                type="button"
                className="cwl-dag-footer-link"
                data-testid="dag-open-session"
                disabled={current.sessionId === null}
                title={current.sessionId === null ? '该任务尚未分配会话' : '前往主题页查看会话'}
                onClick={() => openCoworkPanel('topics')}
              >
                打开会话
              </button>
              {currentWorkItem === null ? null : (
                <button
                  type="button"
                  className="cwl-dag-footer-link"
                  data-testid="dag-open-work-item"
                  onClick={() => openWorkItem(currentWorkItem, current.title)}
                >
                  契约（工作项）
                </button>
              )}
              {current.status === 'done' || current.status === 'merge_ready' ? (
                <button
                  type="button"
                  className="cwl-dag-footer-link"
                  disabled
                  title="交接查看器尚未接入"
                >
                  交接
                </button>
              ) : null}
              {currentInbox !== null && onFocusInbox !== undefined ? (
                <button
                  type="button"
                  className="cwl-dag-footer-link"
                  data-testid="dag-open-inbox"
                  onClick={() => onFocusInbox(currentInbox.itemId)}
                >
                  去收件箱
                </button>
              ) : null}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
