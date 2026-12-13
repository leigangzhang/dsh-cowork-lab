/**
 * text-anchor 变异补充：建议排序的三级键（start、createdAt、输入顺序）与相邻原文分段。
 * 规则见 src/core/text-anchor.ts 文件头第四节。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anchorFromRange, suggestionSegments, type SuggestionSegment } from '../../src/core/index.ts'
import type { Suggestion } from '../../src/protocol/index.ts'

function suggestion(
  suggestionId: string,
  text: string,
  start: number,
  end: number,
  createdAt: string,
  status: Suggestion['status'] = 'open',
): Suggestion {
  return {
    suggestionId,
    documentId: 'W1',
    threadId: null,
    anchor: anchorFromRange(text, start, end, 1),
    replacement: `[${suggestionId}]`,
    author: 'topic',
    rationale: '',
    status,
    createdAt,
    resolvedAt: null,
  }
}

function placedIds(segments: readonly SuggestionSegment[]): string[] {
  return segments.flatMap((segment) => (segment.kind === 'delete' ? [segment.suggestionId] : []))
}

const T1 = '2026-12-05T06:00:01.000Z'
const T2 = '2026-12-05T06:00:02.000Z'

test('suggestionSegments：同一 start、同一 createdAt 时按输入顺序放置', () => {
  const layout = suggestionSegments('aaaa', 1, [
    suggestion('S1', 'aaaa', 1, 2, T1),
    suggestion('S2', 'aaaa', 1, 2, T1),
    suggestion('S3', 'aaaa', 1, 2, T1),
  ])

  assert.deepEqual(placedIds(layout.segments), ['S1'])
  assert.deepEqual(layout.conflicts, ['S2', 'S3'])
})

test('suggestionSegments：start 不同时先按 start 排，不受 createdAt 反向影响', () => {
  const layout = suggestionSegments('abcd', 1, [
    suggestion('S1', 'abcd', 0, 1, T2),
    suggestion('S2', 'abcd', 2, 3, T1),
  ])

  assert.deepEqual(placedIds(layout.segments), ['S1', 'S2'])
})
