/**
 * 运行参数与预算的项目默认值（草案值，来源见架构文稿「定时器」「动态重规划」）。
 * 计划可以覆盖其中任意一项。
 */
import type { PlanBudgets, RunParams } from './model.ts'

export const DEFAULT_BUDGETS: PlanBudgets = Object.freeze({
  maxReplans: 5,
  maxStallsPerTask: 3,
  maxResetsPerTask: 2,
  tokens: null,
  wallClockMinutes: null,
})

export const DEFAULT_RUN_PARAMS: RunParams = Object.freeze({
  maxActiveTopics: 3,
  featureBindsTopic: true,
  blackoutWindows: [],
  utcOffsetMinutes: 480,
  models: Object.freeze({ master: 'default', planner: 'default', topic: 'default', reviewer: 'default' }),
  subagentModel: 'default',
  router: Object.freeze({ model: 'default', effort: 'low' as const }),
  autonomy: 'manual',
  lowRiskSelfMerge: false,
  budgets: DEFAULT_BUDGETS,
  watchdogTickSeconds: 60,
  deadlines: Object.freeze({ dispatchToStartMinutes: 5, heartbeatMinutes: 15, reportGraceMinutes: 10 }),
  rotation: Object.freeze({ softTokens: 350_000, hardTokens: 500_000 }),
})

/** 开工到完成的墙钟上限 = 规模估算 × 2（分钟）。 */
export const SIZE_ESTIMATE_MINUTES = Object.freeze({ S: 30, M: 90, L: 240 })
