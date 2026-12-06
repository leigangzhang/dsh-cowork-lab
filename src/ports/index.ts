/** 宿主相关能力全部走这些接口；核心代码只依赖端口，不依赖宿主。 */
export type { Clock } from './clock.ts'
export type { EventLog } from './event-log.ts'
export type { ApprovalSignal, DeliveryMode, ObservedSession, SessionHost, SessionToolCall } from './session-host.ts'
export type { Ticker } from './ticker.ts'
export type { KvStore } from './kv-store.ts'
export type { PanelPublisher } from './publisher.ts'
export type { TopicDirectory } from './topic-directory.ts'
export type { MergeHost } from './merge-host.ts'

import type { Clock } from './clock.ts'
import type { EventLog } from './event-log.ts'
import type { SessionHost } from './session-host.ts'
import type { Ticker } from './ticker.ts'
import type { KvStore } from './kv-store.ts'
import type { PanelPublisher } from './publisher.ts'

/** 适配器一次性提供的全部端口。 */
export interface Ports {
  readonly clock: Clock
  readonly events: EventLog
  readonly sessions: SessionHost
  readonly ticker: Ticker
  readonly kv: KvStore
  readonly publisher: PanelPublisher
}
