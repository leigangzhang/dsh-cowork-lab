/**
 * 看门狗：每个 tick 和进程启动时，比较期望状态（assignment、任务）与观察状态（session/list），
 * 只产生信号，不直接改业务状态。不重启宿主、不中止运行中的回合、不强制归档会话。
 *
 * 处置阶梯（由调用方按信号执行）：
 * 1. 向主题 steer 一条状态询问，要求它调用 cowork_task_report；
 * 2. 仍无响应：任务标为 suspect，经消息总线以 high 优先级上报 master；
 * 3. 会话丢失：调度器回收租约；幂等任务回到 ready，非幂等任务交规划器。
 *
 * P2 实现；P0 只定接口。
 */
import type { Assignment, IsoTime, Plan, Task, WatchdogSignalKind } from '../protocol/index.ts'
import type { ObservedSession } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'

export interface WatchdogInput {
  readonly now: IsoTime
  readonly plans: readonly Plan[]
  readonly tasks: readonly Task[]
  readonly assignments: readonly Assignment[]
  readonly sessions: readonly ObservedSession[]
  /** 已经发过状态询问、还没回应的 assignment，避免重复询问。 */
  readonly queriedAssignmentIds: readonly string[]
}

export interface WatchdogFinding {
  readonly kind: WatchdogSignalKind
  readonly assignmentId: string | null
  readonly taskId: string | null
  /** 下一步处置。 */
  readonly action: 'status_query' | 'mark_suspect' | 'reclaim' | 'resend_policies' | 'alert'
  readonly evidence: string
}

export function evaluateLeases(_input: WatchdogInput): readonly WatchdogFinding[] {
  throw new NotImplementedError('evaluateLeases')
}
