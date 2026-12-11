/**
 * DAG 视图（P3，Claude 写）：React Flow 只当引擎（画布、平移缩放、边、键盘选中），节点外观和颜色由我们的类与
 * --cwk-* token 画；布局来自核心 dagLayout（层 = 最长前驱链，层内按 Feature、任务顺序），不用 React Flow 的布局。
 *
 * - 节点：任务号 + 状态 Chip，一行标题，一行观测（活跃耗时 · token）。边：任务依赖实线，Feature 依赖虚线。
 * - 选中节点：底部详情条显示单个任务的运行观测（会话、开工、完成、耗时、token 已用 / 预计、派发次数、前驱）；
 *   与选中节点相连的边高亮。点空白处或「关闭」取消选中。没有选中时详情条显示整个计划的一句提示。
 * - 不可拖动、不可连线；视口由我们按画布宽度自己算（缩放 ≤ 1、整图居中），不用 React Flow 的 fitView
 *   （它在首帧量尺寸前后不稳定，截图会漂）；用户平移缩放后保留，画布尺寸变了再重算。
 * - 补丁预览（P5）：计划有待批准的补丁提案时，画布上方一条补丁条（原因、增删改计数、预览开关、批准 / 驳回）。
 *   预览打开时按 patchOverlay 叠加：新增节点虚线绿框、改动节点黄框、取消节点变淡加删除线；新增的边绿色、删掉的边红色虚线。
 *   批准 / 驳回走收件箱同一个条目的 apply_patch / reject_patch。新增任务还没有观测，节点和详情条显示「补丁新增」。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import {
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type Viewport,
} from '@xyflow/react'
import { DEFAULT_RUN_PARAMS } from '../../../src/protocol/index.ts'
import { dagLayout, effectiveRunParams, taskEstimateMinutes, taskPredecessors, type TaskObservation } from '../../../src/core/index.ts'
import { openWorkItem } from '../host/host-sim.ts'
import { patchOverlay, type NodeDiff } from './patch-preview.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import {
  formatClock,
  formatMinutes,
  formatTokens,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
  type PlanViewData,
} from './plan-view-data.ts'

export interface PlanDagProps {
  readonly data: PlanViewData
  readonly onResolveInbox?: (itemId: string, actionId: string) => void
  readonly focusTaskId?: string | null
  readonly focusNonce?: number
  readonly onFocusInbox?: (itemId: string) => void
}

const DAG_LEGEND = [
  { tone: 'ok', label: '已完成' },
  { tone: 'accent', label: '运行中' },
  { tone: 'model', label: '待你审核' },
  { tone: 'danger', label: '异常' },
  { tone: 'neutral', label: '排队' },
] as const

const DIFF_LABEL: Readonly<Record<NodeDiff, string>> = { added: '补丁新增', changed: '补丁修改', removed: '补丁取消' }

function patchTitle(reason: string): string {
  const line = reason.split('\n')[0]?.trim() ?? ''
  return line === '' ? '未说明原因' : line
}

const NODE_W = 184
const NODE_H = 76
const GAP_X = 56
const GAP_Y = 16
const PAD = 24

type TaskNodeData = {
  readonly obs: TaskObservation
  readonly dim: boolean
  readonly diff: NodeDiff | null
  readonly critical: boolean
}
type TaskNode = Node<TaskNodeData, 'task'>

function TaskNodeView({ data, selected }: NodeProps<TaskNode>): ReactElement {
  const { obs } = data
  return (
    <div
      className="cwl-dag-node"
      data-testid={`dag-node-${obs.taskId}`}
      data-status={obs.status}
      data-tone={TASK_STATUS_TONE[obs.status]}
      data-selected={selected ? 'true' : undefined}
      data-dim={data.dim ? 'true' : undefined}
      data-diff={data.diff ?? undefined}
      data-critical={data.critical ? 'true' : undefined}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} className="cwl-dag-handle" />
      <div className="cwl-dag-node-h">
        <span className="cwl-dag-node-id">{obs.taskId}</span>
        <Chip className="cwl-chip" tone={TASK_STATUS_TONE[obs.status]}>
          {TASK_STATUS_LABEL[obs.status]}
        </Chip>
      </div>
      <div className="cwl-dag-node-title" title={obs.title}>
        {obs.title}
      </div>
      <div className="cwl-dag-node-meta">
        {data.diff === null ? `${formatMinutes(obs.activeMinutes)} · ${formatTokens(obs.tokens)}` : DIFF_LABEL[data.diff]}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} className="cwl-dag-handle" />
    </div>
  )
}

const NODE_TYPES = { task: TaskNodeView }

const NODE_HANDLES = [
  { type: 'target' as const, position: Position.Left, x: 0, y: NODE_H / 2, width: 1, height: 1 },
  { type: 'source' as const, position: Position.Right, x: NODE_W - 1, y: NODE_H / 2, width: 1, height: 1 },
]

export function PlanDag({
  data,
  onResolveInbox,
  focusTaskId = null,
  focusNonce = 0,
  onFocusInbox,
}: PlanDagProps): ReactElement {
  const [selected, setSelected] = useState<string | null>(null)
  const [previewOn, setPreviewOn] = useState(true)
  const [highlightCritical, setHighlightCritical] = useState(false)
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
    // 补丁新增的任务还没有观测：按任务本身补一条空观测。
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
  const utcOffset = effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params.utcOffsetMinutes
  const current = selected === null ? null : (observations.get(selected) ?? null)

  // 与选中节点相连的任务（含自己）；其余节点变淡。
  // 预览时边取叠加结果（含删掉的边），否则取布局的边。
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

  const nodes: TaskNode[] = layout.nodes.flatMap((node) => {
    const obs = observations.get(node.taskId)
    if (obs === undefined) return []
    const onCritical = highlightCritical && criticalSet.has(node.taskId)
    const dim = linked !== null
      ? !linked.has(node.taskId)
      : (highlightCritical && criticalSet.size > 0 && !criticalSet.has(node.taskId))
    return [{
      id: node.taskId,
      type: 'task' as const,
      position: { x: PAD + node.layer * (NODE_W + GAP_X), y: PAD + node.order * (NODE_H + GAP_Y) },
      data: { obs, dim, diff: shown?.nodes.get(node.taskId) ?? null, critical: onCritical },
      width: NODE_W,
      height: NODE_H,
      // 手柄位置直接给出（左中、右中），边不再依赖节点被测量；测量与投影更新赛跑时边会偶尔画不出来（P7 修偶发失败）。
      handles: NODE_HANDLES,
      selected: node.taskId === selected,
      draggable: false,
      connectable: false,
      ariaLabel: `${node.taskId} ${obs.title} ${TASK_STATUS_LABEL[obs.status]}`,
    }]
  })
  const edges: Edge[] = drawnEdges.map((edge) => {
    const edgeKey = `${edge.from}->${edge.to}`
    const hot = selected !== null && (edge.from === selected || edge.to === selected)
    const crit = highlightCritical && criticalEdges.has(edgeKey)
    const diff = edge.diff === 'kept' ? '' : ` cwl-dag-edge-${edge.diff}`
    return {
      id: edgeKey,
      source: edge.from,
      target: edge.to,
      className: `cwl-dag-edge cwl-dag-edge-${edge.via}${diff}${hot ? ' cwl-dag-edge-hot' : ''}${crit ? ' cwl-dag-edge-critical' : ''}`,
      selectable: false,
      focusable: false,
    }
  })

  const rows = layout.nodes.reduce((max, node) => Math.max(max, node.order + 1), 0)
  const graphW = PAD * 2 + layout.layers * (NODE_W + GAP_X) - GAP_X
  const graphH = PAD * 2 + rows * (NODE_H + GAP_Y) - GAP_Y
  const height = Math.min(420, Math.max(160, graphH))

  const fitGraph = useCallback((): void => {
    const element = canvasRef.current
    if (element === null) return
    const width = element.clientWidth
    if (width === 0) return
    const zoom = Math.min(1, width / graphW, height / graphH)
    setViewport({ x: (width - graphW * zoom) / 2, y: (height - graphH * zoom) / 2, zoom })
  }, [graphW, graphH, height])

  // 整图放进画布：缩放 ≤ 1，居中。画布尺寸或图变化时重算。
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
  const currentDiff = current === null ? null : (shown?.nodes.get(current.taskId) ?? null)
  const currentPreds = current === null ? [] : (preds.get(current.taskId) ?? []).map((p) => p.taskId)
  const currentSuccs = current === null ? [] : (succs.get(current.taskId) ?? [])

  const patchBar = proposal === null || overlay === null ? null : (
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
        {previewOn ? '隐藏预览' : '预览补丁'}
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

  return (
    <div className="cwl-dag" data-testid="plan-dag" onKeyDown={onKeyDown}>
      <div className="cwl-dag-toolbar" data-testid="dag-toolbar">
        <Button
          variant="secondary"
          className="cwl-btn cwl-dag-tool-btn"
          testId="dag-critical-toggle"
          ariaPressed={highlightCritical}
          disabled={data.criticalPath.length === 0}
          onClick={() => setHighlightCritical((on) => !on)}
        >
          <span data-testid="plan-critical-path">关键路径</span>
        </Button>
        <div className="cwl-dag-zoom" role="group" aria-label="画布缩放">
          <Button
            variant="secondary"
            className="cwl-btn cwl-dag-tool-btn"
            testId="dag-zoom-out"
            ariaLabel="缩小"
            disabled={viewport.zoom <= 0.4}
            onClick={() => zoomBy(-0.15)}
          >
            −
          </Button>
          <span className="cwl-dag-zoom-pct" data-testid="dag-zoom-pct">
            {Math.round(viewport.zoom * 100)}%
          </span>
          <Button
            variant="secondary"
            className="cwl-btn cwl-dag-tool-btn"
            testId="dag-zoom-in"
            ariaLabel="放大"
            disabled={viewport.zoom >= 1.5}
            onClick={() => zoomBy(0.15)}
          >
            +
          </Button>
          <Button
            variant="secondary"
            className="cwl-btn cwl-dag-tool-btn"
            testId="dag-zoom-fit"
            onClick={fitGraph}
          >
            适应
          </Button>
        </div>
      </div>
      {patchBar}
      <div className="cwl-dag-canvas" style={{ height }} data-testid="dag-canvas" ref={canvasRef}>
        <ReactFlow<TaskNode, Edge>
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
          onNodeClick={(_event, node) => setSelected(node.id)}
          onPaneClick={() => setSelected(null)}
          onSelectionChange={({ nodes: picked }) => {
            if (picked.length > 0) setSelected(picked[0]!.id)
          }}
        />
      </div>
      <div className="cwl-dag-legend" data-testid="dag-legend">
        {DAG_LEGEND.map((item) => (
          <span className="cwl-dag-legend-item" key={item.tone}>
            <span className="cwl-dag-legend-dot" data-tone={item.tone} aria-hidden="true" />
            {item.label}
          </span>
        ))}
        <span className="cwl-dag-legend-note">行 = Feature，列 = 依赖层级</span>
      </div>
      {current === null ? (
        <p className="cwl-dag-hint" data-testid="dag-detail-empty">
          {shown === null
            ? '选中一个任务查看运行观测。实线是任务依赖，虚线是 Feature 依赖。'
            : '补丁预览：绿色是新增，黄色是修改，红色是取消的任务和删掉的依赖。批准前计划不变。'}
        </p>
      ) : (
        <section className="cwl-dag-detail" data-testid="dag-detail" aria-label={`${current.taskId} 运行观测`}>
          <div className="cwl-dag-detail-h">
            <span className="cwl-dag-node-id">{current.taskId}</span>
            <span className="cwl-dag-detail-title">{current.title}</span>
            <Chip className="cwl-chip" tone={TASK_STATUS_TONE[current.status]}>
              {TASK_STATUS_LABEL[current.status]}
            </Chip>
            {criticalSet.has(current.taskId) ? (
              <Chip className="cwl-chip" tone="warn">关键路径</Chip>
            ) : null}
            {currentDiff === null ? null : (
              <Chip className="cwl-chip" tone={currentDiff === 'removed' ? 'danger' : currentDiff === 'added' ? 'ok' : 'warn'}>
                {DIFF_LABEL[currentDiff]}
              </Chip>
            )}
            {currentInbox !== null && onFocusInbox !== undefined ? (
              <Button
                className="cwl-btn"
                variant="secondary"
                testId="dag-open-inbox"
                onClick={() => onFocusInbox(currentInbox.itemId)}
              >
                去收件箱
              </Button>
            ) : null}
            {currentWorkItem === null ? null : (
              <Button
                className="cwl-btn"
                variant="secondary"
                testId="dag-open-work-item"
                onClick={() => openWorkItem(currentWorkItem, current.title)}
              >
                打开文档
              </Button>
            )}
            <Button className="cwl-btn" variant="ghost" testId="dag-detail-close" onClick={() => setSelected(null)}>
              关闭
            </Button>
          </div>
          <dl className="cwl-dag-facts">
            <Fact label="会话" value={current.sessionId ?? '—'} />
            <Fact label="开工" value={formatClock(current.dispatchedAt, utcOffset)} />
            <Fact label="完成" value={formatClock(current.finishedAt, utcOffset)} />
            <Fact label="活跃耗时" value={formatMinutes(current.activeMinutes)} />
            <Fact label="token" value={`${formatTokens(current.tokens)} / ${formatTokens(current.estimateTokens)}`} />
            <Fact label="派发" value={`${current.attempts} 次`} />
            <div className="cwl-dag-fact">
              <dt>前驱</dt>
              <dd className="cwl-dag-links">
                {currentPreds.length === 0 ? '无' : currentPreds.map((id) => (
                  <button key={id} type="button" className="cwl-dag-link" onClick={() => setSelected(id)}>
                    ← {id}
                  </button>
                ))}
              </dd>
            </div>
            <div className="cwl-dag-fact">
              <dt>后继</dt>
              <dd className="cwl-dag-links">
                {currentSuccs.length === 0 ? '无' : currentSuccs.map((id) => (
                  <button key={id} type="button" className="cwl-dag-link" onClick={() => setSelected(id)}>
                    → {id}
                  </button>
                ))}
              </dd>
            </div>
            {currentTask !== null && currentTask.contract.inScope.length > 0 ? (
              <div className="cwl-dag-fact cwl-dag-fact-wide">
                <dt>写集合</dt>
                <dd title={currentTask.contract.inScope.join(', ')}>
                  {currentTask.contract.inScope.join('、')}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>
      )}
    </div>
  )
}

function Fact({ label, value }: { readonly label: string; readonly value: string }): ReactElement {
  return (
    <div className="cwl-dag-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
