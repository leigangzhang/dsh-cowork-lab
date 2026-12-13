/**
 * studio 变异补齐：StudioError 默认文案、file 资料扩展名、同时间排序的类别与 entryId
 * 后备规则、空事件日志返回原投影、projectReviews 只收 review.recorded。
 * 规则见 src/core/studio.ts 文件头。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  EMPTY_DOCUMENTS,
  EMPTY_PROJECTION,
  EMPTY_STUDIO_ASSETS,
  projectReviews,
  projectStudioAssets,
  StudioError,
  studioEntries,
  type DocumentProjection,
  type StudioAssetProjection,
} from '../../src/core/index.ts'
import type { Document, DomainEvent, PatchProposal, StudioAsset } from '../../src/protocol/index.ts'

const AT = '2026-12-05T06:00:00.000Z'

function asset(assetId: string, overrides: Partial<StudioAsset> = {}): StudioAsset {
  return {
    assetId,
    role: 'input',
    source: 'upload',
    title: `资料 ${assetId}`,
    location: `uploads/${assetId}.png`,
    sessionId: null,
    taskId: null,
    createdAt: AT,
    ...overrides,
  }
}

function document(documentId: string, overrides: Partial<Document> = {}): Document {
  return {
    documentId,
    planId: 'P1',
    taskId: null,
    title: `文档 ${documentId}`,
    path: `docs/${documentId}.md`,
    kind: 'markdown',
    text: '# 标题\n',
    revision: 1,
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  }
}

function proposal(proposalId: string): PatchProposal {
  return {
    proposalId,
    planId: 'P1',
    patch: { planId: 'P1', baseRev: 1, reason: '拆分', ops: [] },
    features: [],
    tasks: [],
    cancelledTaskIds: [],
    approvalReasons: [],
    issues: [],
    inboxItemId: 'inbox-PR1',
    status: 'stale',
    createdAt: AT,
    resolvedAt: AT,
  }
}

function assets(entries: readonly StudioAsset[]): StudioAssetProjection {
  return { seq: 0, assets: new Map(entries.map((entry) => [entry.assetId, entry])) }
}

test('StudioError：没有 message 时用 code 作文案', () => {
  assert.equal(new StudioError('empty_field').message, 'empty_field')
})

test('studioEntries：file 资料按最后一个扩展名取 subtype', () => {
  const entries = studioEntries({
    plans: EMPTY_PROJECTION,
    documents: EMPTY_DOCUMENTS,
    assets: assets([asset('A1', { role: 'output', source: 'file', location: '/README.md' })]),
  })
  assert.equal(entries[0]?.subtype, 'MD')
})

test('studioEntries：同一时间先按类别、再按 entryId 排序', () => {
  const documents: DocumentProjection = {
    ...EMPTY_DOCUMENTS,
    items: new Map([['W1', document('W1')]]),
  }
  const entries = studioEntries({
    plans: { ...EMPTY_PROJECTION, proposals: new Map([['PR1', proposal('PR1')]]) },
    documents,
    assets: EMPTY_STUDIO_ASSETS,
  })
  assert.deepEqual(entries.map((entry) => entry.entryId), ['report:PR1', 'document:W1'])
})

test('studioEntries：同类别同时间按 entryId 升序，与输入顺序无关', () => {
  const entries = studioEntries({
    plans: EMPTY_PROJECTION,
    documents: EMPTY_DOCUMENTS,
    assets: assets([asset('C'), asset('B'), asset('A')]),
  })
  assert.deepEqual(entries.map((entry) => entry.entryId), ['input:A', 'input:B', 'input:C'])
})

test('projectStudioAssets：空事件日志返回原投影（引用不变）', () => {
  const base = assets([asset('A1')])
  assert.equal(projectStudioAssets(base, []), base)
})

test('projectReviews：非 review.recorded 事件不产生评审', () => {
  const events: DomainEvent[] = [{
    seq: 1,
    at: AT,
    projectId: 'proj',
    type: 'timer.cleared',
    actor: 'plugin',
    payload: { timerId: 'x' },
  }]
  assert.deepEqual(projectReviews(events), [])
})
