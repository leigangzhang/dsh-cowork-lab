/**
 * 宿主模拟：替代 DSH 宿主提供给插件的三样东西——右侧栏标签注册、当前 sessionId、SSE。
 * 只在原型里使用，可以丢弃；迁回时由宿主插槽和真实 EventSource 替代。
 *
 * 右侧栏标签（T-0030）：
 * - `register` 注册固定标签（Cowork），排在最前、不能关；
 * - `open({ id, title, render })` 打开实例标签，id 已存在就切过去，不重复开；
 * - `close(id)` 只关实例标签，关掉当前标签后回到相邻标签；
 * - `subscribe` / `getSnapshot` 给 React 的 useSyncExternalStore 用。
 * 分栏、全屏由真宿主提供，原型不做。
 *
 * URL 参数（e2e 与截图用）：
 * - `session=<id>`：当前 sessionId，默认 `lab-session-1`；
 * - `theme=dark`：暗色（宿主在 body 上设 `data-ds-dark-theme`）；
 * - `hb=<ms>`：模拟 SSE 心跳间隔，默认 15000；`hb=0` 关闭心跳（截图用）。
 */
import type { ReactElement } from 'react'
import { PANEL_HEARTBEAT_SECONDS, PROTOCOL_VERSION, type PanelStreamEvent } from '../../../src/protocol/index.ts'

export interface HostContext {
  readonly sessionId: string
  readonly theme: 'light' | 'dark'
  /** 左侧主区标题行里的项目名。 */
  readonly projectName: string
  /** 左侧主区初始标签；没给时由 shell 决定（Chat）。 */
  readonly mainTab: 'chat' | 'cowork' | null
}

/** 对应宿主 sidebarRightTabs.register 的参数；实例标签由 open 打开。 */
export interface SidebarTabSpec {
  readonly id: string
  readonly title: string
  /** 标签前的小图标（T-0045）：Cowork 固定标签用 'cowork'；工作项标签用种类，缺省时宿主壳按工作项查。 */
  readonly icon?: 'cowork' | 'markdown' | 'diagram' | 'canvas'
  /** 计数徽标；0 或缺省不显示。 */
  readonly badge?: number
  readonly render: (context: HostContext) => ReactElement
}

/** 已打开的一个标签：注册的固定标签不可关，open 打开的实例标签可关。 */
export interface SidebarTabEntry extends SidebarTabSpec {
  readonly closable: boolean
}

export interface SidebarTabsState {
  readonly tabs: readonly SidebarTabEntry[]
  readonly activeId: string
}

const registered: SidebarTabSpec[] = []
let opened: SidebarTabSpec[] = []
let activeId = ''
const listeners = new Set<() => void>()
let state: SidebarTabsState = { tabs: [], activeId: '' }

function entries(): readonly SidebarTabEntry[] {
  return [
    ...registered.map((tab) => ({ ...tab, closable: false })),
    ...opened.map((tab) => ({ ...tab, closable: true })),
  ]
}

function notify(): void {
  for (const listener of listeners) listener()
}

function rebuild(): void {
  const tabs = entries()
  if (!tabs.some((tab) => tab.id === activeId)) activeId = tabs[0]?.id ?? ''
  state = { tabs, activeId }
  notify()
}

/** 工作项实例标签的 id 约定；标题取工作项标题。 */
export function workItemTabId(workItemId: string): string {
  return `work-item:${workItemId}`
}

export const sidebarRightTabs = {
  register(spec: SidebarTabSpec): () => void {
    registered.push(spec)
    if (activeId === '') activeId = spec.id
    rebuild()
    return () => {
      const index = registered.indexOf(spec)
      if (index >= 0) {
        registered.splice(index, 1)
        rebuild()
      }
    }
  },

  open(spec: SidebarTabSpec): void {
    if (state.tabs.some((tab) => tab.id === spec.id)) {
      sidebarRightTabs.activate(spec.id)
      return
    }
    opened = [...opened, spec]
    activeId = spec.id
    rebuild()
  },

  close(id: string): void {
    const index = state.tabs.findIndex((tab) => tab.id === id && tab.closable)
    if (index < 0) return
    // 关掉当前标签后回到相邻标签：优先右边的，没有就取左边的。
    const fallback = state.tabs[index + 1]?.id ?? state.tabs[index - 1]?.id ?? ''
    opened = opened.filter((tab) => tab.id !== id)
    if (activeId === id) activeId = fallback
    rebuild()
  },

  activate(id: string): void {
    if (activeId === id || !state.tabs.some((tab) => tab.id === id)) return
    activeId = id
    state = { tabs: state.tabs, activeId }
    notify()
  },

  list(): readonly SidebarTabEntry[] {
    return state.tabs
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  getSnapshot(): SidebarTabsState {
    return state
  },
}

export type WorkItemTabFactory = (workItemId: string, title: string) => SidebarTabSpec

let workItemTabFactory: WorkItemTabFactory | null = null

/** 由 main.tsx 注入：工作项标签的渲染需要 live 核心，host-sim 不直接依赖它。 */
export function registerWorkItemTabFactory(factory: WorkItemTabFactory): void {
  workItemTabFactory = factory
}

/** 计划列表等面板入口打开工作项标签；同一 id 只开一个。 */
export function openWorkItem(workItemId: string, title: string): void {
  if (workItemTabFactory === null) throw new Error('工作项标签未注册：只有 ?demo=live 会注册')
  sidebarRightTabs.open(workItemTabFactory(workItemId, title))
}

/** 右侧 Cowork 面板的切换请求：工作室的报告卡 / 工作项卡切到计划 / 收件箱条目 / 选中任务。 */
export interface CoworkPanelRequest {
  readonly tab: string
  readonly focusInboxItemId: string | null
  readonly focusTaskId: string | null
  /** 每次请求 +1；同一个 tab 连续请求也能触发。 */
  readonly nonce: number
}

const INITIAL_COWORK_REQUEST: CoworkPanelRequest = {
  tab: 'plan',
  focusInboxItemId: null,
  focusTaskId: null,
  nonce: 0,
}
let coworkPanelRequest: CoworkPanelRequest = INITIAL_COWORK_REQUEST
const coworkPanelListeners = new Set<() => void>()

export const coworkPanelNavigation = {
  open(tab: string, focusInboxItemId: string | null = null, focusTaskId: string | null = null): void {
    coworkPanelRequest = { tab, focusInboxItemId, focusTaskId, nonce: coworkPanelRequest.nonce + 1 }
    for (const listener of coworkPanelListeners) listener()
  },
  subscribe(listener: () => void): () => void {
    coworkPanelListeners.add(listener)
    return () => coworkPanelListeners.delete(listener)
  },
  getSnapshot(): CoworkPanelRequest {
    return coworkPanelRequest
  },
}

/** 左侧主区的切换请求（T-0046）：活动流的「Artifact 工作室」链接、资料条目的「工作室」。 */
export interface MainAreaRequest {
  readonly tab: 'chat' | 'cowork'
  /** 切到某个主题会话时带上；null 是主会话。 */
  readonly session: { readonly sessionId: string; readonly title: string } | null
  readonly nonce: number
}

let mainAreaRequest: MainAreaRequest = { tab: 'chat', session: null, nonce: 0 }
const mainAreaListeners = new Set<() => void>()

export const mainAreaNavigation = {
  open(tab: 'chat' | 'cowork', session: MainAreaRequest['session'] = null): void {
    mainAreaRequest = { tab, session, nonce: mainAreaRequest.nonce + 1 }
    for (const listener of mainAreaListeners) listener()
  },
  subscribe(listener: () => void): () => void {
    mainAreaListeners.add(listener)
    return () => mainAreaListeners.delete(listener)
  },
  getSnapshot(): MainAreaRequest {
    return mainAreaRequest
  },
}

/** 工作室等左侧入口：先保证右侧栏停在 Cowork，再请求内部标签。 */
export function openCoworkPanel(
  tab: string,
  focusInboxItemId: string | null = null,
  focusTaskId: string | null = null,
): void {
  sidebarRightTabs.activate('cowork')
  coworkPanelNavigation.open(tab, focusInboxItemId, focusTaskId)
}

export function readHostContext(search: string): HostContext & { readonly heartbeatMs: number } {
  const params = new URLSearchParams(search)
  const hb = params.get('hb')
  const main = params.get('main')
  return {
    sessionId: params.get('session') ?? 'lab-session-1',
    theme: params.get('theme') === 'dark' ? 'dark' : 'light',
    projectName: params.get('project') ?? 'dsh-cowork',
    mainTab: main === 'chat' || main === 'cowork' ? main : null,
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
