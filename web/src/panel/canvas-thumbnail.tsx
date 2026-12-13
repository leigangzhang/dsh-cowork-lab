/**
 * 画布缩略图（P7：合并 canvas-view 与 artifact-studio 的两份副本）。
 * 不加载 Excalidraw，只用场景元素画轻量 SVG：矩形 / 椭圆 / 菱形画形状，箭头 / 线 / 手绘画折线，
 * 文字元素只画文字；有 angle 的元素绕中心旋转。已删除的元素不画。颜色只走 token。
 */
import type { ReactElement } from 'react'
import type { CanvasScene } from '../../../src/core/index.ts'
import type { CanvasElement } from '../../../src/protocol/index.ts'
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

interface ElementBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly angle: number
}

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function emptyBounds(): Bounds {
  return {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  }
}

function extendBounds(bounds: Bounds, x: number, y: number): void {
  bounds.minX = Math.min(bounds.minX, x)
  bounds.minY = Math.min(bounds.minY, y)
  bounds.maxX = Math.max(bounds.maxX, x)
  bounds.maxY = Math.max(bounds.maxY, y)
}

function elementBox(element: CanvasElement): ElementBox | null {
  const x = numberField(element, 'x')
  const y = numberField(element, 'y')
  const width = numberField(element, 'width')
  const height = numberField(element, 'height')
  if (x === null || y === null || width === null || height === null) return null
  return { x, y, width, height, angle: numberField(element, 'angle') ?? 0 }
}

function collectTextElement(box: ElementBox, element: CanvasElement, bounds: Bounds, labels: ThumbLabel[], labelChars: number): void {
  const text = element['text']
  if (typeof text !== 'string' || text === '') return
  labels.push({ x: box.x, y: box.y + Math.min(Math.abs(box.height), 20), text: text.replace(/\s+/g, ' ').slice(0, labelChars) })
  extendBounds(bounds, box.x, box.y)
  extendBounds(bounds, box.x + Math.abs(box.width), box.y + Math.abs(box.height))
}

function collectLinearElement(
  box: ElementBox,
  element: CanvasElement,
  type: string,
  bounds: Bounds,
  shapes: ThumbShape[],
): void {
  const points = elementPoints(element)
  if (points.length < 2) return
  for (const [px, py] of points) extendBounds(bounds, box.x + px, box.y + py)
  shapes.push({
    kind: 'line',
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    angle: box.angle,
    points,
    arrow: type === 'arrow',
  })
}

function collectShapeElement(
  box: ElementBox,
  element: CanvasElement,
  type: unknown,
  bounds: Bounds,
  shapes: ThumbShape[],
  labels: ThumbLabel[],
  labelChars: number,
): void {
  const width = Math.abs(box.width)
  const height = Math.abs(box.height)
  const kind = type === 'ellipse' ? 'ellipse' : type === 'diamond' ? 'diamond' : 'rect'
  shapes.push({ kind, x: box.x, y: box.y, width, height, angle: box.angle, points: [], arrow: false })
  extendBounds(bounds, box.x, box.y)
  extendBounds(bounds, box.x + width, box.y + height)
  const text = element['text']
  if (typeof text === 'string' && text !== '') {
    labels.push({ x: box.x + 4, y: box.y + Math.min(height, 20), text: text.slice(0, labelChars) })
  }
}

export function thumbnailModel(scene: CanvasScene, labelChars = 30): ThumbnailModel {
  const shapes: ThumbShape[] = []
  const labels: ThumbLabel[] = []
  const bounds = emptyBounds()
  for (const element of scene.elements) {
    if (element['isDeleted'] === true) continue
    const box = elementBox(element)
    if (box === null) continue
    const type = element['type']
    if (type === 'text') {
      collectTextElement(box, element, bounds, labels, labelChars)
      continue
    }
    if (typeof type === 'string' && LINEAR.has(type)) {
      collectLinearElement(box, element, type, bounds, shapes)
      continue
    }
    collectShapeElement(box, element, type, bounds, shapes, labels, labelChars)
  }
  if (shapes.length === 0 && labels.length === 0) return { viewBox: '0 0 320 200', shapes: [], labels: [] }
  const padding = 16
  return {
    viewBox: `${bounds.minX - padding} ${bounds.minY - padding} ${Math.max(1, bounds.maxX - bounds.minX + padding * 2)} ${Math.max(1, bounds.maxY - bounds.minY + padding * 2)}`,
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
