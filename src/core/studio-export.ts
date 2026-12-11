/**
 * 图表与画布导出进工作室、素材库（P8，协议 1.9.0，模块 studio-export）。规则以 tests/rules/studio-export.test.ts 为准。
 * 图片本身由宿主在面板里渲染（Mermaid → SVG，Excalidraw → SVG / PNG）后写到 location；这里只登记资料、给出位置。
 *
 * 一、exportLocation(item, format)：`exports/<文件名>-r<revision>.<format>`，文件名 = item.path 最后一个 '/' 之后的部分
 *  去掉最后一个 '.' 及之后（没有 '.' 就整段）；去完为空用 workItemId。
 *
 * 二、createExportCommand({ projectId, ports, newAssetId }).exportWorkItem({ workItemId, format, role? }) = POST /work-items/:workItemId/export：
 *  读整个事件日志，工作项用 projectWorkItems(EMPTY_WORK_ITEMS, events)，资料用 projectStudioAssets(EMPTY_STUDIO_ASSETS, events)。按顺序：
 *  1. 工作项不存在 → 抛 ExportError('unknown_item')；
 *  2. kind 是 markdown → 'not_exportable'；kind 是 diagram 且 format 不是 svg → 'unsupported_format'；
 *     format 不在 EXPORT_FORMATS 里 → 'unsupported_format'；
 *  3. 已有资料的 exportOf 与 { workItemId, revision: item.revision, format } 相同 → 'duplicate'；
 *  4. asset = { assetId: newAssetId(), role: role ?? 'output', source: 'export', title: `<item.title> · r<revision>`,
 *     location: exportLocation(item, format), sessionId: null, taskId: item.taskId, createdAt: now,
 *     exportOf: { workItemId, revision: item.revision, format } }；
 *     另一条资料（不论来源）的 location 与它相同 → 'duplicate'。
 *  5. 一次 append studio.asset_added { asset }（actor 'user'，at = clock.now()），写入后推送 → { assetId }。
 *
 * 三、assetLibrary(assets) → LibraryItem[]（GET /studio/library）：资料里 location 去掉查询串（第一个 '?' 及之后）后，
 *  扩展名（最后一个 '/' 之后部分里最后一个 '.' 之后，转小写）是 png、jpg、jpeg、gif、svg、webp 之一的。
 *  每条 { assetId, title, location, source, exportOf: asset.exportOf ?? null, markdown: imageMarkdown(title, location), createdAt }。
 *  排序：createdAt 降序，同时刻 assetId 升序。imageMarkdown 见 src/core/markdown-tools.ts。
 */
import {
  EXPORT_FORMATS,
  type ExportFormat,
  type LibraryItem,
  type NewDomainEvent,
  type ProjectId,
  type StudioAsset,
  type StudioAssetRole,
  type WorkItem,
  type WorkItemId,
} from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'
import { imageMarkdown } from './markdown-tools.ts'
import { EMPTY_STUDIO_ASSETS, projectStudioAssets } from './studio.ts'
import { EMPTY_WORK_ITEMS, projectWorkItems } from './work-item.ts'

export const EXPORT_ERROR_CODES = ['unknown_item', 'not_exportable', 'unsupported_format', 'duplicate'] as const
export type ExportErrorCode = (typeof EXPORT_ERROR_CODES)[number]

export class ExportError extends Error {
  readonly code: ExportErrorCode
  constructor(code: ExportErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'ExportError'
    this.code = code
  }
}

export function exportLocation(item: Pick<WorkItem, 'workItemId' | 'path' | 'revision'>, format: ExportFormat): string {
  const segment = item.path.slice(item.path.lastIndexOf('/') + 1)
  const dot = segment.lastIndexOf('.')
  const stem = dot >= 0 ? segment.slice(0, dot) : segment
  const name = stem === '' ? item.workItemId : stem
  return `exports/${name}-r${item.revision}.${format}`
}

export interface ExportCommandDeps {
  readonly projectId: ProjectId
  readonly ports: Pick<Ports, 'clock' | 'events' | 'publisher'>
  readonly newAssetId: () => string
}

export interface ExportCommand {
  exportWorkItem(input: {
    readonly workItemId: WorkItemId
    readonly format: ExportFormat
    readonly role?: StudioAssetRole
  }): Promise<{ readonly assetId: string }>
}

export function createExportCommand(deps: ExportCommandDeps): ExportCommand {
  return {
    exportWorkItem: async ({ workItemId, format, role }) => {
      const events = await deps.ports.events.read()
      const workItems = projectWorkItems(EMPTY_WORK_ITEMS, events)
      const assets = projectStudioAssets(EMPTY_STUDIO_ASSETS, events)

      const item = workItems.items.get(workItemId)
      if (item === undefined) {
        throw new ExportError('unknown_item', `工作项不存在：${workItemId}`)
      }
      if (item.kind === 'markdown') {
        throw new ExportError('not_exportable', `markdown 工作项不能导出：${workItemId}`)
      }
      if (item.kind === 'diagram' && format !== 'svg') {
        throw new ExportError('unsupported_format', `图表只能导出 SVG：${format}`)
      }
      if (!EXPORT_FORMATS.includes(format)) {
        throw new ExportError('unsupported_format', `不支持的导出格式：${format}`)
      }

      const revision = item.revision
      for (const asset of assets.assets.values()) {
        const exported = asset.exportOf
        if (
          exported !== undefined
          && exported.workItemId === workItemId
          && exported.revision === revision
          && exported.format === format
        ) {
          throw new ExportError('duplicate', `同一版同一格式已经导出过：${workItemId} r${revision} ${format}`)
        }
      }

      const now = deps.ports.clock.now()
      const location = exportLocation(item, format)
      for (const asset of assets.assets.values()) {
        if (asset.location === location) {
          throw new ExportError('duplicate', `资料位置已被占用：${location}`)
        }
      }
      const asset: StudioAsset = {
        assetId: deps.newAssetId(),
        role: role ?? 'output',
        source: 'export',
        title: `${item.title} · r${revision}`,
        location,
        sessionId: null,
        taskId: item.taskId,
        createdAt: now,
        exportOf: { workItemId, revision, format },
      }
      const event: NewDomainEvent = {
        at: now,
        projectId: deps.projectId,
        type: 'studio.asset_added',
        actor: 'user',
        payload: { asset },
      }
      const written = await deps.ports.events.append([event])
      for (const writtenEvent of written) {
        deps.ports.publisher.publish(deps.projectId, { type: 'event', event: writtenEvent })
      }
      return { assetId: asset.assetId }
    },
  }
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'])

function imageExtension(location: string): string | null {
  const query = location.indexOf('?')
  const path = query >= 0 ? location.slice(0, query) : location
  const segment = path.slice(path.lastIndexOf('/') + 1)
  const dot = segment.lastIndexOf('.')
  if (dot < 0) return null
  return segment.slice(dot + 1).toLowerCase()
}

export function assetLibrary(assets: Iterable<StudioAsset>): readonly LibraryItem[] {
  const items: LibraryItem[] = []
  for (const asset of assets) {
    const extension = imageExtension(asset.location)
    if (extension === null || !IMAGE_EXTENSIONS.has(extension)) continue
    items.push({
      assetId: asset.assetId,
      title: asset.title,
      location: asset.location,
      source: asset.source,
      exportOf: asset.exportOf ?? null,
      markdown: imageMarkdown(asset.title, asset.location),
      createdAt: asset.createdAt,
    })
  }
  return items.sort((left, right) => {
    const byTime = Date.parse(right.createdAt) - Date.parse(left.createdAt)
    if (byTime !== 0) return byTime
    return left.assetId < right.assetId ? -1 : left.assetId > right.assetId ? 1 : 0
  })
}
