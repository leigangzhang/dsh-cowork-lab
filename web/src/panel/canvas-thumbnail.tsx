/**
 * 画布缩略图（P7：合并 canvas-view 与 artifact-studio 的两份副本）。
 * 不加载 Excalidraw，只用场景元素画轻量 SVG：矩形 / 椭圆 / 菱形画形状，箭头 / 线 / 手绘画折线，
 * 文字元素只画文字；有 angle 的元素绕中心旋转。已删除的元素不画。颜色只走 token。
 */
import type { ReactElement } from 'react'
import type { CanvasScene } from '../../../src/core/index.ts'
import { elementPoints, numberField } from './canvas-geometry.ts'

export interface ThumbShape {
  readonly kind: 'rect' | 'ellipse' | 'diamond' | 'line'
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  /** 弧度；绕包围盒中心。 */
  readonly angle: number
  /** line：相对 (x, y) 的点。 */
  readonly points: ReadonlyArray<readonly [number, number]>
  readonly arrow: boolean
}

export interface ThumbLabel {
  readonly x: number
  readonly y: number
  readonly text: string
}

export interface ThumbnailModel {
  readonly viewBox: string
  readonly shapes: readonly ThumbShape[]
  readonly labels: readonly ThumbLabel[]
}

const LINEAR = new Set(['arrow', 'line', 'freedraw'])

export function thumbnailModel(scene: CanvasScene, labelChars = 30): ThumbnailModel {
  const shapes: ThumbShape[] = []
  const labels: ThumbLabel[] = []
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  const extend = (x: number, y: number): void => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  for (const element of scene.elements) {
    if (element['isDeleted'] === true) continue
    const x = numberField(element, 'x')
    const y = numberField(element, 'y')
    const width = numberField(element, 'width')
    const height = numberField(element, 'height')
    if (x === null || y === null || width === null || height === null) continue
    const type = element['type']
    const angle = numberField(element, 'angle') ?? 0
    const text = element['text']
    if (type === 'text') {
      if (typeof text === 'string' && text !== '') {
        labels.push({ x, y: y + Math.min(Math.abs(height), 20), text: text.replace(/\s+/g, ' ').slice(0, labelChars) })
        extend(x, y)
        extend(x + Math.abs(width), y + Math.abs(height))
      }
      continue
    }
    if (typeof type === 'string' && LINEAR.has(type)) {
      const points = elementPoints(element)
      if (points.length < 2) continue
      for (const [px, py] of points) extend(x + px, y + py)
      shapes.push({ kind: 'line', x, y, width, height, angle, points, arrow: type === 'arrow' })
      continue
    }
    const box = { x, y, width: Math.abs(width), height: Math.abs(height) }
    const kind = type === 'ellipse' ? 'ellipse' : type === 'diamond' ? 'diamond' : 'rect'
    shapes.push({ kind, ...box, angle, points: [], arrow: false })
    extend(box.x, box.y)
    extend(box.x + box.width, box.y + box.height)
    if (typeof text === 'string' && text !== '') {
      labels.push({ x: box.x + 4, y: box.y + Math.min(box.height, 20), text: text.slice(0, labelChars) })
    }
  }
  if (shapes.length === 0 && labels.length === 0) return { viewBox: '0 0 320 200', shapes: [], labels: [] }
  const padding = 16
  return {
    viewBox: `${minX - padding} ${minY - padding} ${Math.max(1, maxX - minX + padding * 2)} ${Math.max(1, maxY - minY + padding * 2)}`,
    shapes,
    labels,
  }
}

const FILL = 'var(--cwk-surfaceMuted)'
const STROKE = 'var(--cwk-soft)'

function rotation(shape: ThumbShape): string | undefined {
  if (shape.angle === 0) return undefined
  const cx = shape.x + shape.width / 2
  const cy = shape.y + shape.height / 2
  return `rotate(${(shape.angle * 180) / Math.PI} ${cx} ${cy})`
}

function Shape({ shape }: { readonly shape: ThumbShape }): ReactElement {
  const transform = rotation(shape)
  switch (shape.kind) {
    case 'ellipse':
      return (
        <ellipse
          cx={shape.x + shape.width / 2}
          cy={shape.y + shape.height / 2}
          rx={shape.width / 2}
          ry={shape.height / 2}
          fill={FILL}
          stroke={STROKE}
          strokeWidth={2}
          transform={transform}
        />
      )
    case 'diamond': {
      const { x, y, width: w, height: h } = shape
      return (
        <polygon
          points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`}
          fill={FILL}
          stroke={STROKE}
          strokeWidth={2}
          transform={transform}
        />
      )
    }
    case 'line': {
      const points = shape.points.map(([px, py]) => `${shape.x + px},${shape.y + py}`).join(' ')
      const last = shape.points[shape.points.length - 1]
      const prev = shape.points[shape.points.length - 2]
      let head: string | null = null
      if (shape.arrow && last !== undefined && prev !== undefined) {
        const tipX = shape.x + last[0]
        const tipY = shape.y + last[1]
        const theta = Math.atan2(last[1] - prev[1], last[0] - prev[0])
        const size = 10
        const left = [tipX - size * Math.cos(theta - 0.45), tipY - size * Math.sin(theta - 0.45)]
        const right = [tipX - size * Math.cos(theta + 0.45), tipY - size * Math.sin(theta + 0.45)]
        head = `${left[0]},${left[1]} ${tipX},${tipY} ${right[0]},${right[1]}`
      }
      return (
        <g transform={transform}>
          <polyline points={points} fill="none" stroke={STROKE} strokeWidth={2} />
          {head === null ? null : <polyline points={head} fill="none" stroke={STROKE} strokeWidth={2} />}
        </g>
      )
    }
    default:
      return (
        <rect
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={8}
          fill={FILL}
          stroke={STROKE}
          strokeWidth={2}
          transform={transform}
        />
      )
  }
}

export function CanvasMiniature({ model }: { readonly model: ThumbnailModel }): ReactElement {
  return (
    <svg viewBox={model.viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label="画布缩略图">
      {model.shapes.map((shape, index) => <Shape key={`shape-${index}`} shape={shape} />)}
      {model.labels.map((label, index) => (
        <text key={`label-${index}`} x={label.x} y={label.y} fill="var(--cwk-ink)" fontSize={20}>
          {label.text}
        </text>
      ))}
    </svg>
  )
}
