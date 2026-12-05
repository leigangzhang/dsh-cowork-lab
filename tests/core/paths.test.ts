import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasGlob, pathOverlaps, scopesOverlap } from '../../src/core/index.ts'

const OVERLAP: readonly [string, string, boolean][] = [
  ['src/a.ts', 'src/a.ts', true],
  ['./src/a.ts', 'src/a.ts', true],
  ['src/', 'src/a.ts', true],
  ['src/a.ts', 'src/', true],
  ['src/core/', 'src/', true],
  ['src/core', 'src/core/', true],
  ['src/core', 'src/core/x.ts', false],
  ['src/a.ts', 'src/b.ts', false],
  ['src/ab/', 'src/a/', false],
  ['web/', 'src/', false],
]

for (const [a, b, expected] of OVERLAP) {
  test(`pathOverlaps(${a}, ${b}) = ${expected}`, () => {
    assert.equal(pathOverlaps(a, b), expected)
    assert.equal(pathOverlaps(b, a), expected)
  })
}

test('scopesOverlap：任一为空（只读）时不相交', () => {
  assert.equal(scopesOverlap([], ['src/']), false)
  assert.equal(scopesOverlap(['src/a.ts', 'web/'], ['web/x.tsx']), true)
})

test('hasGlob', () => {
  assert.equal(hasGlob('src/**/*.ts'), true)
  assert.equal(hasGlob('src/a.ts'), false)
})
