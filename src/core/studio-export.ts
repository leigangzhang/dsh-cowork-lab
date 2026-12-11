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
import type { ExportFormat, LibraryItem, ProjectId, StudioAsset, StudioAssetRole, WorkItem, WorkItemId } from '../protocol/index.ts'
import type { Ports } from '../ports/index.ts'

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

export function exportLocation(_item: Pick<WorkItem, 'workItemId' | 'path' | 'revision'>, _format: ExportFormat): string {
  throw new Error('exportLocation 尚未实现（tests/rules/studio-export.pending）')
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

export function createExportCommand(_deps: ExportCommandDeps): ExportCommand {
  return {
    exportWorkItem: async () => {
      throw new Error('exportWorkItem 尚未实现（tests/rules/studio-export.pending）')
    },
  }
}

export function assetLibrary(_assets: Iterable<StudioAsset>): readonly LibraryItem[] {
  throw new Error('assetLibrary 尚未实现（tests/rules/studio-export.pending）')
}
