/** 画布纯几何（web/src/panel/canvas-geometry.ts）：查看态命中支持旋转与线性元素。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hitTestCanvasElement } from '../../web/src/panel/canvas-geometry.ts'
import type { CanvasElement } from '../../src/protocol/index.ts'

const rect = (id: string, extra: Record<string, unknown> = {}): CanvasElement =>
  ({ id, type: 'rectangle', x: 0, y: 0, width: 100, height: 20, version: 1, ...extra }) as CanvasElement

test('命中：包围盒内命中，后画的优先，已删除跳过', () => {
  const a = rect('a')
  const b = rect('b', { x: 50 })
  assert.equal(hitTestCanvasElement([a, b], 60, 10)?.id, 'b')
  assert.equal(hitTestCanvasElement([a, b], 10, 10)?.id, 'a')
  assert.equal(hitTestCanvasElement([a, { ...b, isDeleted: true }], 60, 10)?.id, 'a')
  assert.equal(hitTestCanvasElement([a], 10, 30), null)
})

test('命中：旋转 90° 的长条按旋转后的形状判断', () => {
  const bar = rect('bar', { angle: Math.PI / 2 })
  // 中心 (50, 10)；转 90° 后是竖条：x 在 40..60，y 在 -40..60。
  assert.equal(hitTestCanvasElement([bar], 50, 50)?.id, 'bar')
  assert.equal(hitTestCanvasElement([bar], 90, 10), null)
})

test('命中：箭头按点集范围加余量，负方向的点也算', () => {
  const arrow = { id: 'ar', type: 'arrow', x: 100, y: 100, width: 80, height: 0, points: [[0, 0], [-80, 0]], version: 1 } as unknown as CanvasElement
  assert.equal(hitTestCanvasElement([arrow], 60, 102)?.id, 'ar')
  assert.equal(hitTestCanvasElement([arrow], 150, 100), null)
})
