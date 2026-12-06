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

/**
 * 查看态的点击命中：后画的元素优先。点先绕元素包围盒中心反向旋转 angle，再对包围盒判断；
 * 箭头 / 线的包围盒取点集（Excalidraw 的 width / height 也是点集范围，但以 x, y 为原点、可为负）。
 */
export function hitTestCanvasElement(
  elements: readonly CanvasElement[],
  sceneX: number,
  sceneY: number,
): CanvasElement | null {
  for (let index = elements.length - 1; index >= 0; index -= 1) {
    const element = elements[index]
    if (element === undefined || element['isDeleted'] === true) continue
    const x = numberField(element, 'x')
    const y = numberField(element, 'y')
    const width = numberField(element, 'width')
    const height = numberField(element, 'height')
    if (x === null || y === null || width === null || height === null) continue
    let left = x
    let top = y
    let right = x + Math.abs(width)
    let bottom = y + Math.abs(height)
    const points = elementPoints(element)
    if (points.length >= 2) {
      left = x + Math.min(...points.map((point) => point[0]))
      right = x + Math.max(...points.map((point) => point[0]))
      top = y + Math.min(...points.map((point) => point[1]))
      bottom = y + Math.max(...points.map((point) => point[1]))
    }
    const angle = numberField(element, 'angle') ?? 0
    let px = sceneX
    let py = sceneY
    if (angle !== 0) {
      const cx = (left + right) / 2
      const cy = (top + bottom) / 2
      const cos = Math.cos(-angle)
      const sin = Math.sin(-angle)
      px = cx + (sceneX - cx) * cos - (sceneY - cy) * sin
      py = cy + (sceneX - cx) * sin + (sceneY - cy) * cos
    }
    // 细线给 4 个场景单位的余量，免得点不中。
    const slack = points.length >= 2 ? 4 : 0
    if (px >= left - slack && px <= right + slack && py >= top - slack && py <= bottom + slack) return element
  }
  return null
}

