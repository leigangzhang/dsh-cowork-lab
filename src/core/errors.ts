/** 核心代码的错误类型。 */

/** 规则尚未实现：DSH 按 tests/rules 的表格用例补实现后删除对应的抛出。 */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`未实现：${what}`)
    this.name = 'NotImplementedError'
  }
}

/** 不在 TASK_TRANSITIONS 表里的状态转换。 */
export class IllegalTransitionError extends Error {
  readonly from: string
  readonly to: string
  constructor(from: string, to: string) {
    super(`非法的任务状态转换：${from} → ${to}`)
    this.name = 'IllegalTransitionError'
    this.from = from
    this.to = to
  }
}
