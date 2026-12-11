/**
 * 项目记忆（T-0049）：按交互稿（docs/design/p7/project-memory.png）重排。
 *
 * 左侧分类导航（规则 / 决策 / 约定与所有权 / 计划摘要 / 变更记录）带计数，右侧是可滚动的内容区；
 * 面板窄于 600px 时导航变成顶部一行下划线标签（样式在 project-memory-styles.ts，按容器宽度切换）。
 *
 * 数据全部来自现有协议：
 * - 规则：plans[].policies 按项目汇总，同一 policyId 只出一张；取最新计划的 policiesRev 做版本标签。
 * - 决策：DecisionRecord（标题、状态、类别、日期），链接打开正文工作项。
 * - 约定与所有权、计划摘要：协议还没有数据，显示空状态 / 虚线说明框，计数为 0。
 * - 变更记录：runParamChanges，每次保存运行参数一条。
 * 设计稿里有、协议还没有的数据（规则来源、送达数、违反次数、原话、「新增规则」等）不在这里造。
 */
import { useRef, useState, type ReactElement } from 'react'
import type { DecisionRecord, Plan, Policy } from '../../../src/protocol/index.ts'
import {
  DECISION_CLASS_NAMES,
  DECISION_STATUS_NAMES,
  RUN_PARAM_FIELD_NAMES,
  type RunParamChange,
} from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'

export interface ProjectMemoryProps {
  readonly plans: readonly Plan[]
  /** 没有任何 policy / 决策 / 变更时显示的空状态文字（取自面板标签定义）。 */
  readonly emptyText: string
  /** P7：决策记录（新的在前）；不给为空。 */
  readonly decisions?: readonly DecisionRecord[]
  /** 打开一条决策记录的正文。 */
  readonly onOpenDecision?: (record: DecisionRecord) => void
  /** P7（1.6.0）：运行参数变更记录（新的在前）；不给为空。 */
  readonly runParamChanges?: readonly RunParamChange[]
}

const MEMORY_CATEGORIES = [
  { id: 'rules', label: '规则' },
  { id: 'decisions', label: '决策' },
  { id: 'conventions', label: '约定与所有权' },
  { id: 'plan-summary', label: '计划摘要' },
  { id: 'changes', label: '变更记录' },
] as const
type MemoryCategoryId = (typeof MEMORY_CATEGORIES)[number]['id']

/** 一条规则 + 它来自的计划（同一 policyId 跨计划时取最近更新的那份），带项目级序号。 */
interface RuleEntry {
  readonly policy: Policy
  readonly plan: Plan
  readonly ordinal: number
}

function formatCreatedAt(at: string): string {
  return `${at.slice(0, 16).replace('T', ' ')} UTC`
}

function isEnforcedByConfig(enforcedBy: string | null): boolean {
  return enforcedBy !== null && enforcedBy.trim() !== ''
}

/** 最近更新的计划；没有计划时为 null。 */
function latestPlan(plans: readonly Plan[]): Plan | null {
  let latest: Plan | null = null
  for (const plan of plans) {
    if (
      latest === null
      || Date.parse(plan.updatedAt) > Date.parse(latest.updatedAt)
      || (Date.parse(plan.updatedAt) === Date.parse(latest.updatedAt) && plan.planId.localeCompare(latest.planId) > 0)
    ) {
      latest = plan
    }
  }
  return latest
}

/** 规则按项目汇总：同一 policyId 只留最近更新计划里的那份，按创建时间分配序号（r1, r2…），展示时新的在前。 */
function projectRules(plans: readonly Plan[]): readonly RuleEntry[] {
  const ordered = [...plans].sort(
    (left, right) =>
      Date.parse(left.updatedAt) - Date.parse(right.updatedAt) || left.planId.localeCompare(right.planId),
  )
  const byPolicy = new Map<string, { readonly policy: Policy; readonly plan: Plan }>()
  for (const plan of ordered) {
    for (const policy of plan.policies) byPolicy.set(policy.policyId, { policy, plan })
  }
  return [...byPolicy.values()]
    .sort(
      (left, right) =>
        Date.parse(left.policy.createdAt) - Date.parse(right.policy.createdAt)
        || left.policy.policyId.localeCompare(right.policy.policyId),
    )
    .map((entry, index) => ({ ...entry, ordinal: index + 1 }))
    .reverse()
}

export function ProjectMemory({
  plans,
  emptyText,
  decisions = [],
  onOpenDecision,
  runParamChanges = [],
}: ProjectMemoryProps): ReactElement {
  const rules = projectRules(plans)
  const latest = latestPlan(plans)
  const counts: Readonly<Record<MemoryCategoryId, number>> = {
    rules: rules.length,
    decisions: decisions.length,
    conventions: 0,
    'plan-summary': 0,
    changes: runParamChanges.length,
  }
  const [active, setActive] = useState<MemoryCategoryId>('rules')
  const mainRef = useRef<HTMLDivElement>(null)

  if (rules.length === 0 && decisions.length === 0 && runParamChanges.length === 0) {
    return (
      <EmptyState className="cwl-empty" role="status" testId="panel-empty">
        {emptyText}
      </EmptyState>
    )
  }

  const jumpTo = (id: MemoryCategoryId): void => {
    setActive(id)
    const main = mainRef.current
    if (main === null) return
    const section = main.querySelector<HTMLElement>(`[data-memory-section="${id}"]`)
    if (section === null) return
    main.scrollTo({
      top: main.scrollTop + section.getBoundingClientRect().top - main.getBoundingClientRect().top,
      behavior: 'auto',
    })
  }

  return (
    <section className="cwl-mem" data-testid="project-memory" aria-label="项目记忆">
      <nav className="cwl-mem-nav" data-testid="project-memory-nav" aria-label="项目记忆分类">
        <div className="cwl-mem-nav-list">
          {MEMORY_CATEGORIES.map((category) => (
            <Button
              key={category.id}
              variant="ghost"
              className="cwl-btn cwl-mem-nav-item"
              testId={`project-memory-nav-${category.id}`}
              ariaPressed={active === category.id}
              onClick={() => jumpTo(category.id)}
            >
              <span>{category.label}</span>
              <span className="cwl-mem-nav-count" data-testid={`project-memory-count-${category.id}`}>
                {counts[category.id]}
              </span>
            </Button>
          ))}
        </div>
        <p className="cwl-mem-note">这里存长期有效的信息。主会话、新建和轮换的会话都从这里读取，不靠聊天记录传话。</p>
      </nav>

      <div className="cwl-mem-main" ref={mainRef} data-testid="project-memory-main">
        <section
          className="cwl-mem-section"
          data-memory-section="rules"
          data-testid="project-memory-section-rules"
          aria-labelledby="cwl-mem-rules"
        >
          <header className="cwl-mem-section-head">
            <h2 className="cwl-mem-h" id="cwl-mem-rules">规则</h2>
            <Chip className="cwl-chip" testId="project-memory-policies-rev">policies r{latest?.policiesRev ?? 0}</Chip>
          </header>
          {rules.length === 0 ? (
            <p className="cwl-mem-empty">还没有规则。</p>
          ) : (
            <ul className="cwl-mem-cards" data-testid="project-memory-rules">
              {rules.map(({ policy, plan, ordinal }) => {
                const enforced = isEnforcedByConfig(policy.enforcedBy)
                return (
                  <li
                    className="cwl-card cwl-mem-card"
                    data-enforced={enforced ? 'true' : undefined}
                    data-testid={`project-memory-policy-${policy.policyId}`}
                    key={policy.policyId}
                  >
                    <div className="cwl-mem-card-head">
                      <p className="cwl-mem-card-title">{policy.text}</p>
                      <Chip
                        className="cwl-chip"
                        tone={enforced ? 'ok' : 'neutral'}
                        testId={`project-memory-policy-state-${policy.policyId}`}
                      >
                        {enforced ? '已强制' : '写在任务契约'}
                      </Chip>
                    </div>
                    <div className="cwl-mem-card-meta" data-testid={`project-memory-policy-meta-${policy.policyId}`}>
                      <span>{`r${ordinal} · 来自计划 v${plan.rev}`}</span>
                      <span>{formatCreatedAt(policy.createdAt)}</span>
                      {enforced ? <span>{`强制方式：${policy.enforcedBy}`}</span> : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section
          className="cwl-mem-section"
          data-memory-section="decisions"
          data-testid="project-memory-section-decisions"
          aria-labelledby="cwl-mem-decisions"
        >
          <header className="cwl-mem-section-head">
            <h2 className="cwl-mem-h" id="cwl-mem-decisions">
              决策
              <span className="cwl-mem-section-note"> · 影响多个主题的取舍，经评审合并</span>
            </h2>
          </header>
          {decisions.length === 0 ? (
            <p className="cwl-mem-empty">还没有决策。</p>
          ) : (
            <ul className="cwl-mem-cards" data-testid="project-memory-decisions">
              {decisions.map((record) => (
                <li
                  className="cwl-card cwl-mem-card cwl-memory-item"
                  data-testid={`project-memory-decision-${record.decisionId}`}
                  key={record.decisionId}
                >
                  <p className="cwl-mem-card-title">{record.title}</p>
                  <div className="cwl-mem-card-meta">
                    <span>{`${DECISION_STATUS_NAMES[record.status]} · ${DECISION_CLASS_NAMES[record.class]} · ${record.date}`}</span>
                    <Button
                      variant="ghost"
                      className="cwl-btn cwl-memory-link"
                      testId={`project-memory-decision-open-${record.decisionId}`}
                      onClick={() => onOpenDecision?.(record)}
                    >
                      决策记录（工作项）
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className="cwl-mem-section"
          data-memory-section="conventions"
          data-testid="project-memory-section-conventions"
          aria-labelledby="cwl-mem-conventions"
        >
          <header className="cwl-mem-section-head">
            <h2 className="cwl-mem-h" id="cwl-mem-conventions">约定与所有权</h2>
          </header>
          <p className="cwl-mem-empty" data-testid="project-memory-conventions">还没有约定。</p>
        </section>

        <section className="cwl-mem-section" data-memory-section="plan-summary" data-testid="project-memory-section-plan-summary">
          <header className="cwl-mem-section-head">
            <h2 className="cwl-mem-h">计划摘要</h2>
          </header>
          <p className="cwl-mem-placeholder">
            计划结束时由插件写入：目标、实际耗时与 token、重规划次数、遗留问题。完整报告进 Artifact Studio。
          </p>
        </section>

        <section
          className="cwl-mem-section"
          data-memory-section="changes"
          data-testid="project-memory-section-changes"
          aria-labelledby="cwl-mem-changes"
        >
          <header className="cwl-mem-section-head">
            <h2 className="cwl-mem-h" id="cwl-mem-changes">变更记录</h2>
          </header>
          {runParamChanges.length === 0 ? (
            <p className="cwl-mem-empty">还没有变更。</p>
          ) : (
            <ul className="cwl-mem-cards" data-testid="project-memory-run-params">
              {runParamChanges.map((change, index) => (
                <li
                  className="cwl-card cwl-mem-card"
                  data-testid={`project-memory-run-params-${index}`}
                  key={`${change.at}-${index}`}
                >
                  <p className="cwl-mem-card-title">
                    {change.fields.map((field) => RUN_PARAM_FIELD_NAMES[field]).join('、')}
                  </p>
                  <div className="cwl-mem-card-meta">
                    <Chip className="cwl-chip" tone={change.scope === 'project' ? 'neutral' : 'accent'}>
                      {change.scope === 'project' ? '项目默认' : `计划 v${change.rev ?? ''} 覆盖`}
                    </Chip>
                    <span>{formatCreatedAt(change.at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  )
}
