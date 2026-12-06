/**
 * Artifact 工作室与工作项阶段（P6 补充）。规则以 tests/rules/studio.test.ts（模块 studio）为准。
 *
 * 一、workItemStage(view, taskStatus) → WorkItemStage：taskStatus 是工作项所属任务的当前状态（没有任务为 null）。
 *    按顺序，第一条命中的生效：
 *    1. view.confirmedRevision === view.item.revision → 'done'
 *    2. taskStatus === 'cancelled' → 'done'
 *    3. 有 status 为 open 的文字建议或按元素建议 → 'confirm'
 *    4. 有未解决（resolved = false）的批注，它最后一条评论的 author 不是 'user' → 'feedback'
 *    5. taskStatus 是 reported / in_review / merge_ready / done 之一 → 'confirm'
 *    6. 其他 → 'active'
 *
 * 二、projectStudioAssets(base, events)：严格折叠（同 plan-projection：对不上抛 ProjectionError，带 seq）。
 *    每条事件 seq 必须大于当前 seq；studio.asset_added：assetId 不能已存在，插入；studio.asset_removed：必须存在，删除；
 *    其他事件只推进 seq。
 *
 * 三、createStudioCommands(deps)：读整个事件日志折叠，校验，一次 append（at = clock.now()，actor 'user'），
 *    写入后逐条 publisher.publish(projectId, { type: 'event', event })。被拒抛 StudioError(code)，不写事件。
 *  - addAsset(input: Pick<StudioAsset, 'role' | 'source' | 'title' | 'location' | 'sessionId' | 'taskId'>)：
 *    title、location 去首尾空白后为空 → empty_field；source 为 link 且 location 不以 'http://' 或 'https://' 开头 → invalid_link；
 *    已有资料的 location 相同 → duplicate。asset = { assetId: newAssetId(), ...input（title、location 取去空白后）, createdAt: now }。
 *    事件 studio.asset_added。返回 { assetId }。
 *  - removeAsset({ assetId })：不存在 → unknown_asset。事件 studio.asset_removed。
 *
 * 四、studioEntries({ plans, workItems, assets }) → StudioEntry[]：
 *  - 工作项：每个工作项一条。entryId `work-item:<workItemId>`；subtype markdown → '文档'、diagram → '图表'、canvas → '画布'；
 *    title = item.title；task = plans.tasks.get(taskId)；stage = workItemStage(workItemView(...), task?.status ?? null)；
 *    subtitle = (task ? `${task.taskId} ${task.title}` : '手动打开') + ' · ' + 阶段名（confirm 待确认、feedback 需反馈、
 *    active 进行中、done 已完成）；at = item.updatedAt；linked = taskId !== null；target work-item；sessionId null；removable false。
 *  - 报告（重规划）：plans.proposals 里每份提案一条。entryId `report:<proposalId>`；subtype '重规划'；
 *    title = `重规划：<patch.reason 换行换成空格后取前 40 个码点>`；
 *    subtitle = `<状态名> · 取消 <cancelledTaskIds 数> 个任务 · 改动 <tasks 数> 个任务`，状态名 open 待审核、applied 已应用、
 *    rejected 已拒绝、stale 已失效；at = resolvedAt ?? createdAt；linked true；
 *    target：open → { kind: 'inbox', itemId: inboxItemId }，否则 { kind: 'plan', planId }；sessionId null；removable false。
 *  - 资料：每个资料一条。category = role；entryId `<role>:<assetId>`；subtype：link → '链接'，upload → '上传'，
 *    file → location 最后一个 '/' 之后的部分里最后一个 '.' 之后的扩展名转大写（没有扩展名为 '文件'）；title；
 *    refs = plans.tasks 里状态不是 cancelled、contract.inputs 有 ref === location 的任务 id（字符串升序）；
 *    subtitle = (sessionId !== null ? '已关联会话' : '未绑定') + （refs 非空 → ` · ${refs.join('、')} 的契约输入`；
 *    refs 为空且 sessionId 为 null → ' · 等待被任务引用'；否则不加）；
 *    at = createdAt；linked = sessionId !== null；target asset；sessionId；removable true。
 *  - 排序：at 降序，同时间按 entryId 升序。
 */
import type {
  DomainEvent,
  ProjectId,
  StudioAsset,
  StudioEntry,
  TaskStatus,
  WorkItemStage,
  WorkItemView,
} from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { NotImplementedError } from './errors.ts'
import type { Projection } from './plan-projection.ts'
import type { WorkItemProjection } from './work-item.ts'

export interface StudioAssetProjection {
  readonly seq: number
  readonly assets: ReadonlyMap<string, StudioAsset>
}

export const EMPTY_STUDIO_ASSETS: StudioAssetProjection = Object.freeze({ seq: 0, assets: new Map() })

export const STUDIO_ERROR_CODES = ['empty_field', 'invalid_link', 'duplicate', 'unknown_asset'] as const
export type StudioErrorCode = (typeof STUDIO_ERROR_CODES)[number]

export class StudioError extends Error {
  readonly code: StudioErrorCode
  constructor(code: StudioErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'StudioError'
    this.code = code
  }
}

export interface StudioCommandDeps {
  readonly projectId: ProjectId
  readonly ports: Pick<Ports, 'clock' | 'events' | 'publisher'>
  readonly newAssetId: () => string
}

export interface StudioCommands {
  addAsset(
    input: Pick<StudioAsset, 'role' | 'source' | 'title' | 'location' | 'sessionId' | 'taskId'>,
  ): Promise<{ readonly assetId: string }>
  removeAsset(input: { readonly assetId: string }): Promise<void>
}

export function workItemStage(_view: WorkItemView, _taskStatus: TaskStatus | null): WorkItemStage {
  throw new NotImplementedError('workItemStage（P6 补充）')
}

export function projectStudioAssets(_base: StudioAssetProjection, _events: readonly DomainEvent[]): StudioAssetProjection {
  throw new NotImplementedError('projectStudioAssets（P6 补充）')
}

export function createStudioCommands(_deps: StudioCommandDeps): StudioCommands {
  throw new NotImplementedError('createStudioCommands（P6 补充）')
}

export function studioEntries(_input: {
  readonly plans: Projection
  readonly workItems: WorkItemProjection
  readonly assets: StudioAssetProjection
}): StudioEntry[] {
  throw new NotImplementedError('studioEntries（P6 补充）')
}
