/**
 * 画布的纯几何（P7）：缩略图与查看态命中共用。不依赖 React 与 Excalidraw，tests/core 直接测。
 */
import type { CanvasElement } from '../../../src/protocol/index.ts'

export function numberField(element: CanvasElement, key: string): number | null {
  const value = element[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** 线性元素的点（相对元素原点）；没有或格式不对为空表。 */
export function elementPoints(element: CanvasElement): Array<readonly [number, number]> {
  const raw = element['points']
  if (!Array.isArray(raw)) return []
  const points: Array<readonly [number, number]> = []
  for (const point of raw) {
    if (Array.isArray(point) && typeof point[0] === 'number' && typeof point[1] === 'number') points.push([point[0], point[1]])
  }
  return points
}

interface Bounds {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  /** 线性元素：包围盒来自点集，命中时给余量。 */
  readonly hasPoints: boolean
}

/** 元素包围盒；箭头 / 线的包围盒取点集（Excalidraw 的 width / height 也是点集范围，但以 x, y 为原点、可为负）。 */
function elementBounds(element: CanvasElement): Bounds | null {
  const x = numberField(element, 'x')
  const y = numberField(element, 'y')
  const width = numberField(element, 'width')
  const height = numberField(element, 'height')
  if (x === null || y === null || width === null || height === null) return null
  const points = elementPoints(element)
  if (points.length < 2) {
    return { left: x, top: y, right: x + Math.abs(width), bottom: y + Math.abs(height), hasPoints: false }
  }
  return {
    left: x + Math.min(...points.map((point) => point[0])),
    top: y + Math.min(...points.map((point) => point[1])),
    right: x + Math.max(...points.map((point) => point[0])),
    bottom: y + Math.max(...points.map((point) => point[1])),
    hasPoints: true,
  }
}

/** 点绕包围盒中心反向旋转 angle。 */
function unrotatePoint(bounds: Bounds, angle: number, sceneX: number, sceneY: number): { x: number; y: number } {
  if (angle === 0) return { x: sceneX, y: sceneY }
  const cx = (bounds.left + bounds.right) / 2
  const cy = (bounds.top + bounds.bottom) / 2
  const cos = Math.cos(-angle)
  const sin = Math.sin(-angle)
  return {
    x: cx + (sceneX - cx) * cos - (sceneY - cy) * sin,
    y: cy + (sceneX - cx) * sin + (sceneY - cy) * cos,
  }
}

/** 点是否落在包围盒里（含 slack）。 */
function pointInBounds(bounds: Bounds, x: number, y: number): boolean {
  // 细线给 4 个场景单位的余量，免得点不中。
  const slack = bounds.hasPoints ? 4 : 0
  return x >= bounds.left - slack && x <= bounds.right + slack && y >= bounds.top - slack && y <= bounds.bottom + slack
}

/**
 * 查看态的点击命中：后画的元素优先。点先绕元素包围盒中心反向旋转 angle，再对包围盒判断。
 */
export function hitTestCanvasElement(
  elements: readonly CanvasElement[],
  sceneX: number,
  sceneY: number,
): CanvasElement | null {
  for (let index = elements.length - 1; index >= 0; index -= 1) {
    const element = elements[index]
    if (element === undefined || element['isDeleted'] === true) continue
    const bounds = elementBounds(element)
    if (bounds === null) continue
    const point = unrotatePoint(bounds, numberField(element, 'angle') ?? 0, sceneX, sceneY)
    if (pointInBounds(bounds, point.x, point.y)) return element
  }
  return null
}

