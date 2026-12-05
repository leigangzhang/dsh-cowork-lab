/** 时钟端口：核心代码不直接读系统时间，测试用注入时钟，不用 sleep。 */
import type { IsoTime } from '../protocol/index.ts'

export interface Clock {
  /** 当前时间（ISO 8601 UTC）。 */
  now(): IsoTime
}
