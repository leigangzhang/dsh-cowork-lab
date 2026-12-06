/**
 * 项目记忆（T-0023）：按计划分组列出 policies——规则原文、创建时间，以及 enforcedBy 是否落到配置。
 * P7：规则下面列出决策记录（标题、状态、类别、日期；点标题在右侧栏打开正文工作项）。
 * P7（1.6.0）：最后是「运行参数变更」：每次保存运行参数一条（时间、项目默认 / 计划 v<rev>、改了哪些字段）。
 * 规则、决策记录和变更都没有时沿用 Cowork 面板「项目记忆」标签页原有的空状态文字。
 */
import type { ReactElement } from 'react'
import type { DecisionRecord, Plan } from '../../../src/protocol/index.ts'
import { DECISION_CLASS_NAMES, DECISION_STATUS_NAMES, RUN_PARAM_FIELD_NAMES, type RunParamChange } from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'

export interface ProjectMemoryProps {
  readonly plans: readonly Plan[]
  /** 没有任何 policy 时显示的空状态文字（取自面板标签定义）。 */
  readonly emptyText: string
  /** P7：决策记录（新的在前）；不给为空。 */
  readonly decisions?: readonly DecisionRecord[]
  /** 打开一条决策记录的正文。 */
  readonly onOpenDecision?: (record: DecisionRecord) => void
  /** P7（1.6.0）：运行参数变更记录（新的在前）；不给为空。 */
  readonly runParamChanges?: readonly RunParamChange[]
}

const DECISION_TONE = { proposed: 'warn', implemented: 'ok', rejected: 'neutral' } as const

function formatCreatedAt(at: string): string {
  return `${at.slice(0, 16).replace('T', ' ')} UTC`
}

function isEnforcedByConfig(enforcedBy: string | null): boolean {
  return enforcedBy !== null && enforcedBy.trim() !== ''
}

export function ProjectMemory({ plans, emptyText, decisions = [], onOpenDecision, runParamChanges = [] }: ProjectMemoryProps): ReactElement {
  const groups = [...plans]
    .filter((plan) => plan.policies.length > 0)
    .sort(
      (left, right) =>
        Date.parse(left.createdAt) - Date.parse(right.createdAt) || left.planId.localeCompare(right.planId),
    )

  if (groups.length === 0 && decisions.length === 0 && runParamChanges.length === 0) {
    return (
      <EmptyState className="cwl-empty" role="status" testId="panel-empty">
        {emptyText}
      </EmptyState>
    )
  }

  return (
    <section className="cwl-memory" data-testid="project-memory" aria-label="项目记忆">
      {groups.map((plan) => (
        <article className="cwl-memory-group" data-testid={`project-memory-${plan.planId}`} key={plan.planId}>
          <h2 className="cwl-memory-h">{plan.goal}</h2>
          <ul className="cwl-memory-list">
            {plan.policies.map((policy) => {
              const enforced = isEnforcedByConfig(policy.enforcedBy)
              return (
                <li className="cwl-memory-item" data-testid={`project-memory-policy-${policy.policyId}`} key={policy.policyId}>
                  <p className="cwl-memory-text">{policy.text}</p>
                  <div className="cwl-memory-meta">
                    <Chip
                      className="cwl-chip"
                      tone={enforced ? 'accent' : 'neutral'}
                      testId={`project-memory-source-${policy.policyId}`}
                    >
                      {enforced ? '配置强制' : '提示词'}
                    </Chip>
                    <span className="cwl-memory-time">{formatCreatedAt(policy.createdAt)}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        </article>
      ))}
      {decisions.length === 0 ? null : (
        <article className="cwl-memory-group" data-testid="project-memory-decisions">
          <h2 className="cwl-memory-h">决策记录</h2>
          <ul className="cwl-memory-list">
            {decisions.map((record) => (
              <li className="cwl-memory-item" data-testid={`project-memory-decision-${record.decisionId}`} key={record.decisionId}>
                <Button
                  variant="ghost"
                  className="cwl-btn cwl-memory-link"
                  testId={`project-memory-decision-open-${record.decisionId}`}
                  onClick={() => onOpenDecision?.(record)}
                >
                  {record.title}
                </Button>
                <div className="cwl-memory-meta">
                  <Chip className="cwl-chip" tone={DECISION_TONE[record.status]}>{DECISION_STATUS_NAMES[record.status]}</Chip>
                  <Chip className="cwl-chip" tone="neutral">{DECISION_CLASS_NAMES[record.class]}</Chip>
                  <span className="cwl-memory-time">{record.date}</span>
                </div>
              </li>
            ))}
          </ul>
        </article>
      )}
      {runParamChanges.length === 0 ? null : (
        <article className="cwl-memory-group" data-testid="project-memory-run-params">
          <h2 className="cwl-memory-h">运行参数变更</h2>
          <ul className="cwl-memory-list">
            {runParamChanges.map((change, index) => (
              <li className="cwl-memory-item" data-testid={`project-memory-run-params-${index}`} key={`${change.at}-${index}`}>
                <p className="cwl-memory-text">{change.fields.map((field) => RUN_PARAM_FIELD_NAMES[field]).join('、')}</p>
                <div className="cwl-memory-meta">
                  <Chip className="cwl-chip" tone={change.scope === 'project' ? 'neutral' : 'accent'}>
                    {change.scope === 'project' ? '项目默认' : `计划 v${change.rev ?? ''} 覆盖`}
                  </Chip>
                  <span className="cwl-memory-time">{formatCreatedAt(change.at)}</span>
                </div>
              </li>
            ))}
          </ul>
        </article>
      )}
    </section>
  )
}
