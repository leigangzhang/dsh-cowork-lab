/** 画布场景覆盖补齐（T-0068）：嵌套 JSON 字段与按元素合并时的数组比较。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mergeCanvasScenes,
  parseCanvasScene,
  serializeCanvasScene,
  type CanvasScene,
} from '../../src/core/index.ts'
import type { CanvasElement } from '../../src/protocol/index.ts'

const element = (id: string, version: number, extra: Record<string, unknown> = {}): CanvasElement =>
  ({ id, version, ...extra }) as CanvasElement
const scene = (...elements: CanvasElement[]): CanvasScene => ({ elements, appState: {}, files: {} })

test('parseCanvasScene：元素字段与 appState/files 里的数组、对象按 JSON 值接受', () => {
  const raw = JSON.stringify({
    type: 'excalidraw',
    elements: [
      element('a', 1, { type: 'arrow', points: [[0, 0], [10, 10]], customData: { level: [1, true, null] } }),
    ],
    appState: { nested: { list: [1, 2, { deep: true }] } },
    files: { f1: { chunks: [1, 2] } },
  })
  const parsed = parseCanvasScene(raw)
  assert.deepEqual(parsed, {
    elements: [element('a', 1, { type: 'arrow', points: [[0, 0], [10, 10]], customData: { level: [1, true, null] } })],
    appState: { nested: { list: [1, 2, { deep: true }] } },
    files: { f1: { chunks: [1, 2] } },
  })
  assert.deepEqual(parseCanvasScene(serializeCanvasScene(parsed!)), parsed)
})

test('mergeCanvasScenes：两边都改了、数组字段等长且内容相同 → 取 ours，不算冲突', () => {
  const base = scene(element('a', 1, { points: [[0, 0]] }))
  const ours = scene(element('a', 2, { points: [[0, 0], [5, 5]] }))
  const theirs = scene(element('a', 2, { points: [[0, 0], [5, 5]] }))
  assert.deepEqual(mergeCanvasScenes(base, ours, theirs), { scene: ours, conflicts: [] })
})

test('mergeCanvasScenes：两边都改了、数组长度不同 → 冲突，取 ours 并抬版本', () => {
  const base = scene(element('a', 1, { points: [[0, 0]] }))
  const ours = scene(element('a', 2, { points: [[0, 0], [5, 5]] }))
  const theirs = scene(element('a', 2, { points: [[0, 0], [5, 5], [9, 9]] }))
  assert.deepEqual(mergeCanvasScenes(base, ours, theirs), {
    scene: scene(element('a', 3, { points: [[0, 0], [5, 5]] })),
    conflicts: ['a'],
  })
})

test('mergeCanvasScenes：两边都改了、数组等长但内容不同 → 冲突', () => {
  const base = scene(element('a', 1, { points: [[0, 0]] }))
  const ours = scene(element('a', 2, { points: [[0, 0], [5, 5]] }))
  const theirs = scene(element('a', 2, { points: [[0, 0], [6, 6]] }))
  assert.deepEqual(mergeCanvasScenes(base, ours, theirs), {
    scene: scene(element('a', 3, { points: [[0, 0], [5, 5]] })),
    conflicts: ['a'],
  })
})
