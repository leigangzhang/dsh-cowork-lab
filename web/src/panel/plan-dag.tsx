/**
 * DAG 视图（P3，Claude 写）：React Flow 只当引擎（画布、平移缩放、边、键盘选中），节点外观和颜色由我们的类与
 * --cwk-* token 画；布局来自核心 dagLayout（层 = 最长前驱链，层内按 Feature、任务顺序），不用 React Flow 的布局。
 *
 * - 节点：任务号 + 状态 Chip，一行标题，一行观测（活跃耗时 · token）。边：任务依赖实线，Feature 依赖虚线。
 * - 选中节点：底部详情条显示单个任务的运行观测（会话、开工、完成、耗时、token 已用 / 预计、派发次数、前驱）；
 *   与选中节点相连的边高亮。点空白处或「关闭」取消选中。没有选中时详情条显示整个计划的一句提示。
 * - 不可拖动、不可连线；视口由我们按画布宽度自己算（缩放 ≤ 1、整图居中），不用 React Flow 的 fitView
 *   （它在首帧量尺寸前后不稳定，截图会漂）；用户平移缩放后保留，画布尺寸变了再重算。
 */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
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
import { dagLayout, effectiveRunParams, taskPredecessors, type TaskObservation } from '../../../src/core/index.ts'
import { openWorkItem } from '../host/host-sim.ts'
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
}

const NODE_W = 184
const NODE_H = 76
const GAP_X = 56
const GAP_Y = 16
const PAD = 24

type TaskNodeData = { readonly obs: TaskObservation; readonly dim: boolean }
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
        {formatMinutes(obs.activeMinutes)} · {formatTokens(obs.tokens)}
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} className="cwl-dag-handle" />
    </div>
  )
}

const NODE_TYPES = { task: TaskNodeView }

export function PlanDag({ data }: PlanDagProps): ReactElement {
  const [selected, setSelected] = useState<string | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 })
  const layout = useMemo(() => dagLayout({ features: data.features, tasks: data.tasks }), [data.features, data.tasks])
  const preds = useMemo(() => taskPredecessors({ features: data.features, tasks: data.tasks }), [data.features, data.tasks])
  const observations = useMemo(
    () => new Map(data.observation.tasks.map((obs) => [obs.taskId, obs])),
    [data.observation],
  )
  const utcOffset = effectiveRunParams(DEFAULT_RUN_PARAMS, data.plan).params.utcOffsetMinutes
  const current = selected === null ? null : (observations.get(selected) ?? null)

  // 与选中节点相连的任务（含自己）；其余节点变淡。
  const linked = useMemo(() => {
    if (selected === null) return null
    const set = new Set<string>([selected])
    for (const edge of layout.edges) {
      if (edge.from === selected) set.add(edge.to)
      if (edge.to === selected) set.add(edge.from)
    }
    return set
  }, [layout.edges, selected])

  const nodes: TaskNode[] = layout.nodes.flatMap((node) => {
    const obs = observations.get(node.taskId)
    if (obs === undefined) return []
    return [{
      id: node.taskId,
      type: 'task' as const,
      position: { x: PAD + node.layer * (NODE_W + GAP_X), y: PAD + node.order * (NODE_H + GAP_Y) },
      data: { obs, dim: linked !== null && !linked.has(node.taskId) },
      width: NODE_W,
      height: NODE_H,
      selected: node.taskId === selected,
      draggable: false,
      connectable: false,
      ariaLabel: `${node.taskId} ${obs.title} ${TASK_STATUS_LABEL[obs.status]}`,
    }]
  })
  const edges: Edge[] = layout.edges.map((edge) => {
    const hot = selected !== null && (edge.from === selected || edge.to === selected)
    return {
      id: `${edge.from}->${edge.to}`,
      source: edge.from,
      target: edge.to,
      className: `cwl-dag-edge cwl-dag-edge-${edge.via}${hot ? ' cwl-dag-edge-hot' : ''}`,
      selectable: false,
      focusable: false,
    }
  })

  const rows = layout.nodes.reduce((max, node) => Math.max(max, node.order + 1), 0)
  const graphW = PAD * 2 + layout.layers * (NODE_W + GAP_X) - GAP_X
  const graphH = PAD * 2 + rows * (NODE_H + GAP_Y) - GAP_Y
  const height = Math.min(420, Math.max(160, graphH))

  // 整图放进画布：缩放 ≤ 1，居中。画布尺寸或图变化时重算。
  useEffect(() => {
    const element = canvasRef.current
    if (element === null) return
    const fit = (): void => {
      const width = element.clientWidth
      if (width === 0) return
      const zoom = Math.min(1, width / graphW, height / graphH)
      setViewport({ x: (width - graphW * zoom) / 2, y: (height - graphH * zoom) / 2, zoom })
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [graphW, graphH, height])

  const currentWorkItem = current === null ? null : (data.tasks.find((task) => task.taskId === current.taskId)?.workItemId ?? null)

  if (layout.nodes.length === 0) {
    return (
      <div className="cwl-dag" data-testid="plan-dag">
        <p className="cwl-dag-hint">这个计划还没有任务。</p>
      </div>
    )
  }

  return (
    <div className="cwl-dag" data-testid="plan-dag">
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
      {current === null ? (
        <p className="cwl-dag-hint" data-testid="dag-detail-empty">
          选中一个任务查看运行观测。实线是任务依赖，虚线是 Feature 依赖。
        </p>
      ) : (
        <section className="cwl-dag-detail" data-testid="dag-detail" aria-label={`${current.taskId} 运行观测`}>
          <div className="cwl-dag-detail-h">
            <span className="cwl-dag-node-id">{current.taskId}</span>
            <span className="cwl-dag-detail-title">{current.title}</span>
            <Chip className="cwl-chip" tone={TASK_STATUS_TONE[current.status]}>
              {TASK_STATUS_LABEL[current.status]}
            </Chip>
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
            <Fact
              label="前驱"
              value={(preds.get(current.taskId) ?? []).map((p) => p.taskId).join('、') || '无'}
            />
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
