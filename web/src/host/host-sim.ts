/**
 * 宿主模拟：替代 DSH 宿主提供给插件的三样东西——右侧栏标签注册、当前 sessionId、SSE。
 * 只在原型里使用，可以丢弃；迁回时由宿主插槽和真实 EventSource 替代。
 *
 * URL 参数（e2e 与截图用）：
 * - `session=<id>`：当前 sessionId，默认 `lab-session-1`；
 * - `theme=dark`：暗色（宿主在 body 上设 data-ds-dark-theme）；
 * - `hb=<ms>`：模拟 SSE 心跳间隔，默认 15000；`hb=0` 关闭心跳（截图用）。
 */
import type { ReactElement } from 'react'
import { PANEL_HEARTBEAT_SECONDS, PROTOCOL_VERSION, type PanelStreamEvent } from '../../../src/protocol/index.ts'

export interface HostContext {
  readonly sessionId: string
  readonly theme: 'light' | 'dark'
}

/** 对应宿主 sidebarRightTabs.register 的参数（P4 探针确认 multiple 语义后再补实例参数）。 */
export interface SidebarTabSpec {
  readonly id: string
  readonly title: string
  readonly render: (context: HostContext) => ReactElement
}

const tabs: SidebarTabSpec[] = []

export const sidebarRightTabs = {
  register(spec: SidebarTabSpec): () => void {
    tabs.push(spec)
    return () => {
      const index = tabs.indexOf(spec)
      if (index >= 0) tabs.splice(index, 1)
    }
  },
  list(): readonly SidebarTabSpec[] {
    return tabs
  },
}

export function readHostContext(search: string): HostContext & { readonly heartbeatMs: number } {
  const params = new URLSearchParams(search)
  const hb = params.get('hb')
  return {
    sessionId: params.get('session') ?? 'lab-session-1',
    theme: params.get('theme') === 'dark' ? 'dark' : 'light',
    heartbeatMs: hb === null ? PANEL_HEARTBEAT_SECONDS * 1000 : Number(hb),
  }
}

/**
 * 模拟的 SSE 连接：与 EventSource 同形的最小接口。连接后先发 hello，再按间隔发心跳；
 * `emit` 供原型里的内存核心推领域事件。
 */
export class SimulatedEventStream {
  readonly #listeners = new Set<(event: PanelStreamEvent) => void>()
  #timer: ReturnType<typeof setInterval> | null = null
  #closed = false
  #hello: PanelStreamEvent | null = null
  readonly heartbeatMs: number

  constructor(heartbeatMs: number) {
    this.heartbeatMs = heartbeatMs
  }

  /** 订阅；已经发过 hello 时立即补发一次（真实 SSE 每个连接都会先收到 hello）。 */
  subscribe(listener: (event: PanelStreamEvent) => void): () => void {
    this.#listeners.add(listener)
    if (this.#hello !== null) listener(this.#hello)
    return () => this.#listeners.delete(listener)
  }

  /**
   * 开始推送 hello 与心跳。`seq` 是服务端快照对应的最后一条事件序号（协议第 6 节：先拉快照再续传）；
   * 演示数据没有事件日志，保持默认 0。
   */
  open(seq = 0): void {
    queueMicrotask(() => {
      if (this.#closed) return
      this.#hello = { type: 'hello', protocolVersion: PROTOCOL_VERSION, seq }
      this.emit(this.#hello)
      if (this.heartbeatMs > 0) {
        this.#timer = setInterval(() => this.emit({ type: 'heartbeat', at: new Date().toISOString() }), this.heartbeatMs)
      }
    })
  }

  emit(event: PanelStreamEvent): void {
    for (const listener of this.#listeners) listener(event)
  }

  close(): void {
    this.#closed = true
    if (this.#timer !== null) clearInterval(this.#timer)
  }
}
