/**
 * 审批挂起的数据源（P7，补 P2 的协议缺口）：宿主适配器把 approval/asked、approval/decided 与宿主重启折叠成
 * ObservedSession.pendingApprovalSince。纯函数；规则以 tests/rules/approval-tracker.test.ts（模块 approval-tracker）为准。
 *
 * foldApprovalSignal(state, signal)：
 * - asked：requestId 未在挂起表里 → 记 { sessionId, at }；已在 → 不变（同一请求重复推送只认第一次）。
 * - decided：从挂起表删掉 requestId；不在表里 → 不变（重启前的请求在重启后才裁决）。
 * - host_restarted：清空挂起表（重启后孤儿 approval/asked 不算挂起，P2 侦察结论）。
 * pendingApprovalSince(state, sessionId)：该会话挂起请求里最早的 at；没有为 null。
 */
import type { ApprovalSignal } from '../ports/index.ts'
import type { IsoTime, SessionId } from '../protocol/index.ts'

export interface ApprovalTrackerState {
  readonly open: ReadonlyMap<string, { readonly sessionId: SessionId; readonly at: IsoTime }>
}

export const EMPTY_APPROVALS: ApprovalTrackerState = Object.freeze({ open: new Map() })

export function foldApprovalSignal(state: ApprovalTrackerState, signal: ApprovalSignal): ApprovalTrackerState {
  switch (signal.kind) {
    case 'asked': {
      if (state.open.has(signal.requestId)) return state
      const open = new Map(state.open)
      open.set(signal.requestId, { sessionId: signal.sessionId, at: signal.at })
      return { open }
    }
    case 'decided': {
      if (!state.open.has(signal.requestId)) return state
      const open = new Map(state.open)
      open.delete(signal.requestId)
      return { open }
    }
    case 'host_restarted':
      return state.open.size === 0 ? state : { open: new Map() }
  }
}

export function pendingApprovalSince(state: ApprovalTrackerState, sessionId: SessionId): IsoTime | null {
  let earliest: IsoTime | null = null
  for (const entry of state.open.values()) {
    if (entry.sessionId !== sessionId) continue
    if (earliest === null || Date.parse(entry.at) < Date.parse(earliest)) earliest = entry.at
  }
  return earliest
}
