/**
 * 事件日志端口：只追加。宿主适配器落到 `.dsh-cowork/events.jsonl`（或 R2 事件日志），
 * 内存适配器放在数组里。
 */
import type { DomainEvent, NewDomainEvent } from '../protocol/index.ts'

export interface EventLog {
  /** 追加一批事件，原子地分配连续的 seq 并返回带 seq 的事件。 */
  append(events: readonly NewDomainEvent[]): Promise<readonly DomainEvent[]>
  /** 读出 seq 大于 `after` 的事件，按 seq 升序。 */
  read(after?: number): Promise<readonly DomainEvent[]>
  /** 当前最大 seq；空日志为 0。 */
  head(): Promise<number>
  /** 订阅新事件；返回取消订阅函数。 */
  subscribe(listener: (event: DomainEvent) => void): () => void
}
