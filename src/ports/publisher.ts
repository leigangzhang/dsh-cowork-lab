/** 面板推送端口：把 SSE 事件推给订阅了某个项目的面板。 */
import type { PanelStreamEvent, ProjectId } from '../protocol/index.ts'

export interface PanelPublisher {
  publish(projectId: ProjectId, event: PanelStreamEvent): void
}
