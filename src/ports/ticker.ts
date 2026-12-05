/**
 * 周期回调端口：看门狗 tick 用宿主 ctx.interval（不持久，进程重启后由定时器表重新注册），
 * 需要 master 判断的计划定时用宿主 schedule。
 */
import type { IsoTime } from '../protocol/index.ts'

export interface Ticker {
  /** 每 `seconds` 秒调用一次；返回注销函数（由插件 disposer 调用）。 */
  every(seconds: number, callback: () => void | Promise<void>): () => void
  /** 在 `at` 唤醒 master 并附上 `prompt`；返回宿主侧的 schedule id。 */
  scheduleMasterWake(at: IsoTime, prompt: string): Promise<string>
  cancelMasterWake(scheduleId: string): Promise<void>
}
