/**
 * text-anchor 行覆盖：互不重叠的建议把原文切成 text / delete / insert 段；
 * 未覆盖的原文段不会与已有段合并（原实现里的合并分支不可达，已删除）。
 * 规则见 src/core/text-anchor.ts 文件头第四节。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anchorFromRange, suggestionSegments } from '../../src/core/index.ts'
import type { Suggestion } from '../../src/protocol/index.ts'

function suggestion(suggestionId: string, start: number, end: number, replacement: string): Suggestion {
  return {
    suggestionId,
    documentId: 'W1',
    threadId: null,
    anchor: anchorFromRange('abcdef', start, end, 1),
    replacement,
    author: 'topic',
    rationale: '',
    status: 'open',
    createdAt: '2026-12-05T06:00:00.000Z',
    resolvedAt: null,
  }
}

test('suggestionSegments：间隔的原文按原顺序切成独立 text 段', () => {
  const layout = suggestionSegments('abcdef', 1, [
    suggestion('S1', 1, 2, 'X'),
    suggestion('S2', 4, 5, ''),
  ])

  assert.deepEqual(layout, {
    segments: [
      { kind: 'text', text: 'a' },
      { kind: 'delete', text: 'b', suggestionId: 'S1' },
      { kind: 'insert', text: 'X', suggestionId: 'S1' },
      { kind: 'text', text: 'cd' },
      { kind: 'delete', text: 'e', suggestionId: 'S2' },
      { kind: 'text', text: 'f' },
    ],
    conflicts: [],
    stale: [],
  })
})
