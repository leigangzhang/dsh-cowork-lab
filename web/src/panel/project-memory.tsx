/**
 * 项目记忆（T-0023）：按计划分组列出 policies——规则原文、创建时间，以及 enforcedBy 是否落到配置。
 * 没有 policy 时沿用 Cowork 面板「项目记忆」标签页原有的空状态文字。
 */
import type { ReactElement } from 'react'
import type { Plan } from '../../../src/protocol/index.ts'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'

export interface ProjectMemoryProps {
  readonly plans: readonly Plan[]
  /** 没有任何 policy 时显示的空状态文字（取自面板标签定义）。 */
  readonly emptyText: string
}

function formatCreatedAt(at: string): string {
  return `${at.slice(0, 16).replace('T', ' ')} UTC`
}

function isEnforcedByConfig(enforcedBy: string | null): boolean {
  return enforcedBy !== null && enforcedBy.trim() !== ''
}

export function ProjectMemory({ plans, emptyText }: ProjectMemoryProps): ReactElement {
  const groups = [...plans]
    .filter((plan) => plan.policies.length > 0)
    .sort(
      (left, right) =>
        Date.parse(left.createdAt) - Date.parse(right.createdAt) || left.planId.localeCompare(right.planId),
    )

  if (groups.length === 0) {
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
    </section>
  )
}
