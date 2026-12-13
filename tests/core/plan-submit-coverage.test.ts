/**
 * plan-submit 行覆盖：submitPatch 抛出的非 unknown_plan 错误必须原样向上抛，不能吞掉。
 * 规则见 src/core/plan-submit.ts 文件头第六节。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handlePlanSubmit, PlanCommandError, type PatchCommands } from '../../src/core/index.ts'
import type { CoworkPlanSubmitParams, ToolCaller } from '../../src/protocol/index.ts'

const CALLER: ToolCaller = { role: 'subagent', sessionId: 'S-planner', delegationDepth: 1, topicId: null }

test('handlePlanSubmit：补丁命令抛出非 unknown_plan 错误时原样上抛', async () => {
  const commands: PatchCommands = {
    submitPatch: async () => {
      throw new PlanCommandError('illegal_status', '计划已经结束')
    },
    resolveProposal: async () => {
      throw new Error('unused')
    },
  }
  const params: CoworkPlanSubmitParams = {
    kind: 'patch',
    patch: { planId: 'P1', baseRev: 1, reason: '调整', ops: [] },
  }

  await assert.rejects(
    handlePlanSubmit(CALLER, params, commands),
    (error: unknown) => error instanceof PlanCommandError && error.code === 'illegal_status',
  )
})
