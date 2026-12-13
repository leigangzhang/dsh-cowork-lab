/**
 * 批注层调用的工作项命令（P4，Claude）。原型由 live 核心的 WorkItemCommands 提供；
 * 迁回时换成面板路由（POST /work-items/:id/annotations 等，见 src/protocol/panel.ts）。
 */
import type { CommentAttachmentInput, ElementAnchor, SessionId, TextAnchor, WorkItemId } from '../../../src/protocol/index.ts'
import { WorkItemError, type WorkItemCommands, type WorkItemErrorCode } from '../../../src/core/index.ts'

export interface WorkItemActions {
  addAnnotation(anchor: TextAnchor, body: string, attachments?: readonly CommentAttachmentInput[]): Promise<{ readonly threadId: string }>
  /** P6：图表或画布上点元素批注。 */
  addElementAnnotation(element: ElementAnchor, body: string, attachments?: readonly CommentAttachmentInput[]): Promise<{ readonly threadId: string }>
  reply(threadId: string, body: string, attachments?: readonly CommentAttachmentInput[]): Promise<unknown>
  resolveThread(threadId: string, resolved: boolean): Promise<unknown>
  askTopic(threadId: string): Promise<{ readonly sessionId: SessionId }>
  propose(anchor: TextAnchor, replacement: string, threadId: string | null): Promise<{ readonly suggestionId: string }>
  resolveSuggestion(suggestionId: string, accept: boolean): Promise<{ readonly revision: number }>
  revise(baseRevision: number, text: string): Promise<{ readonly revision: number }>
  /** P6：画布保存；版本落后时由核心按元素三方合并。 */
  reviseCanvas(
    baseRevision: number,
    text: string,
  ): Promise<{ readonly revision: number; readonly mergedFrom: number | null; readonly conflicts: readonly string[] }>
  /** P6 补充（T-0045）：确认当前版本（POST /work-items/:id/confirm）。 */
  confirm(revision: number): Promise<void>
  /** P7：图表转为画布（POST /work-items/:id/convert-to-canvas），回新画布的 id。 */
  convertToCanvas(baseRevision: number, text: string): Promise<{ readonly workItemId: WorkItemId }>
}

/** 面板里的操作都以用户身份发出。 */
export function workItemActions(commands: WorkItemCommands, workItemId: WorkItemId): WorkItemActions {
  return {
    addAnnotation: (anchor, body, attachments) => commands.addAnnotation({ workItemId, anchor, body, attachments, author: 'user' }),
    addElementAnnotation: (element, body, attachments) =>
      commands.addElementAnnotation({ workItemId, element, body, attachments, author: 'user' }),
    reply: (threadId, body, attachments) => commands.reply({ threadId, body, attachments, author: 'user' }),
    resolveThread: (threadId, resolved) => commands.resolveThread({ threadId, resolved }),
    askTopic: (threadId) => commands.askTopic({ threadId }),
    propose: (anchor, replacement, threadId) =>
      commands.propose({ workItemId, anchor, replacement, author: 'user', threadId, rationale: '' }),
    resolveSuggestion: (suggestionId, accept) => commands.resolveSuggestion({ suggestionId, accept }),
    revise: (baseRevision, text) => commands.revise({ workItemId, baseRevision, text, source: 'user' }),
    reviseCanvas: (baseRevision, text) => commands.reviseCanvas({ workItemId, baseRevision, text }),
    confirm: (revision) => commands.confirm({ workItemId, revision }),
    convertToCanvas: (baseRevision, text) => commands.convertToCanvas({ workItemId, baseRevision, text }),
  }
}

const ERROR_TEXT: Readonly<Record<WorkItemErrorCode, string>> = {
  unknown_item: '文档不存在',
  unknown_thread: '批注不存在',
  unknown_suggestion: '建议不存在',
  empty_body: '内容不能为空',
  stale_revision: '文档已被改动，请重新选择',
  anchor_not_found: '原文已找不到',
  no_change: '没有改动',
  not_open: '这条建议已处理',
  no_session: '找不到产出这份文档的主题会话',
  wrong_kind: '这种文档不支持这个操作',
  invalid_scene: '画布内容无法解析',
  invalid_element: '元素修改不完整',
  duplicate_element: '同一个元素改了两次',
  stale_element: '元素已被改动，请重新读取',
  bad_attachment: '附件超出限制',
}

export function workItemErrorText(reason: unknown): string {
  if (reason instanceof WorkItemError) return ERROR_TEXT[reason.code]
  return reason instanceof Error ? reason.message : String(reason)
}
