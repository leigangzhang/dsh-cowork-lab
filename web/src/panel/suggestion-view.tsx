/**
 * 修订视图（P4，Claude）：建议模式。把待处理建议叠在 Markdown 源码上（suggestionSegments），
 * 删除的原文划掉、替换文字下划线；上方逐条列出建议，接受 / 拒绝。
 * 与前一条建议重叠的（conflicts）不能直接接受：先处理前一条，它会重新排位。
 */
import { useMemo, useState, type ReactElement } from 'react'
import type { Suggestion, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import { suggestionSegments } from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { formatClock } from './plan-view-data.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

const AUTHOR_LABEL: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '主题', master: '主控' }

export interface SuggestionViewProps {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}

export function SuggestionView({ view, actions, utcOffsetMinutes }: SuggestionViewProps): ReactElement {
  const { item } = view
  const layout = useMemo(() => suggestionSegments(item.text, item.revision, view.suggestions), [item.text, item.revision, view.suggestions])
  const open = view.suggestions.filter((suggestion) => suggestion.status === 'open')
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ readonly id: string; readonly text: string } | null>(null)

  const resolve = (suggestion: Suggestion, accept: boolean): void => {
    if (actions === null) return
    setBusy(suggestion.suggestionId)
    setError(null)
    actions.resolveSuggestion(suggestion.suggestionId, accept).then(
      () => setBusy(null),
      (reason: unknown) => {
        setBusy(null)
        setError({ id: suggestion.suggestionId, text: workItemErrorText(reason) })
      },
    )
  }

  if (open.length === 0) {
    return (
      <div className="cwl-sugg" data-testid="suggestion-view">
        <EmptyState className="cwl-empty" role="status" testId="suggestion-empty">
          没有待处理的建议。
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="cwl-sugg" data-testid="suggestion-view">
      <ol className="cwl-sugg-list" aria-label="待处理建议">
        {open.map((suggestion) => {
          const conflict = layout.conflicts.includes(suggestion.suggestionId)
          const stale = layout.stale.includes(suggestion.suggestionId)
          const id = suggestion.suggestionId
          return (
            <li
              key={id}
              className="cwl-sugg-item"
              data-testid={`suggestion-item-${id}`}
              data-selected={selected === id ? 'true' : undefined}
              onMouseEnter={() => setSelected(id)}
            >
              <p className="cwl-anno-comment-head">
                <span className="cwl-anno-author">{AUTHOR_LABEL[suggestion.author]}的建议</span>
                <span className="cwl-anno-time">
                  第 {suggestion.anchor.startLine} 行 · {formatClock(suggestion.createdAt, utcOffsetMinutes)}
                </span>
              </p>
              <p className="cwl-anno-diff">
                <del className="cwl-anno-del">{suggestion.anchor.quote}</del>
                {suggestion.replacement === '' ? null : <ins className="cwl-anno-ins">{suggestion.replacement}</ins>}
              </p>
              {suggestion.rationale === '' ? null : <p className="cwl-anno-rationale">{suggestion.rationale}</p>}
              <div className="cwl-anno-actions">
                {conflict ? <Chip className="cwl-chip" tone="warn" testId={`suggestion-conflict-${id}`}>与前一条重叠，先处理前一条</Chip> : null}
                {stale ? <Chip className="cwl-chip" tone="warn">原文已找不到</Chip> : null}
                <Button
                  variant="primary"
                  className="cwl-btn"
                  testId={`suggestion-accept-${id}`}
                  disabled={actions === null || busy !== null || conflict || stale}
                  onClick={() => resolve(suggestion, true)}
                >
                  接受
                </Button>
                <Button
                  variant="secondary"
                  className="cwl-btn"
                  testId={`suggestion-reject-${id}`}
                  disabled={actions === null || busy !== null}
                  onClick={() => resolve(suggestion, false)}
                >
                  拒绝
                </Button>
              </div>
              {error?.id === id ? <p className="cwl-anno-error" role="alert">{error.text}</p> : null}
            </li>
          )
        })}
      </ol>

      <pre className="cwl-sugg-source" data-testid="suggestion-source" aria-label="带建议的源码">
        {layout.segments.map((segment, index) => {
          if (segment.kind === 'text') return <span key={index}>{segment.text}</span>
          const Tag = segment.kind === 'delete' ? 'del' : 'ins'
          return (
            <Tag
              key={index}
              className={segment.kind === 'delete' ? 'cwl-anno-del' : 'cwl-anno-ins'}
              data-suggestion-id={segment.suggestionId}
              data-selected={selected === segment.suggestionId ? 'true' : undefined}
              onMouseEnter={() => setSelected(segment.suggestionId)}
            >
              {segment.text}
            </Tag>
          )
        })}
      </pre>
    </div>
  )
}
