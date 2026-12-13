/**
 * 项目记忆（T-0049 / P8 1.7.0）：按设计稿 design/html/Memory.dc.html 重排。
 *
 * 左侧分类导航（规则 / 决策 / 约定与所有权 / 计划摘要 / 变更记录）带计数，右侧是可滚动的内容区；
 * 面板窄于 600px 时导航变成顶部一行下划线标签（样式在 project-memory-styles.ts，按容器宽度切换）。
 *
 * 数据全部来自现有协议：
 * - 规则：GET /memory 的 ProjectMemoryView.rules（来源、送达、违反、版本）与 runParamRules
 *   （禁开时段显示为规则），按设计稿「新的在前」排列。
 * - 决策：DecisionRecord（标题、状态、类别、日期），链接打开正文工作项。
 * - 约定与所有权：Convention（协议已有，演示数据为空时显示空状态）；所有权明细没有设计稿位置，不展示。
 * - 计划摘要：PlanSummary；没有结束的计划时显示设计稿里的虚线说明框。
 * - 变更记录：runParamChanges，每次保存运行参数一条。
 * 「新增规则」走 POST /memory/policies 对应的 createMemoryCommands；「打开运行参数」跳到计划页的编辑弹窗。
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import type {
  DecisionRecord,
  Plan,
  PlanSummary,
  PolicyCheck,
  ProjectMemoryView,
  RuleView,
  RunParamRule,
} from '../../../src/protocol/index.ts'
import {
  DECISION_CLASS_NAMES,
  DECISION_STATUS_NAMES,
  RUN_PARAM_FIELD_NAMES,
  type RunParamChange,
} from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { formatClock } from './plan-view-data.ts'

export interface ProjectMemoryProps {
  readonly plans: readonly Plan[]
  /** GET /memory 的视图（规则、运行参数规则、约定、计划摘要）。 */
  readonly memory: ProjectMemoryView
  /** 没有任何规则 / 决策 / 变更时显示的空状态文字（取自面板标签定义）。 */
  readonly emptyText: string
  /** P7：决策记录（新的在前）；不给为空。 */
  readonly decisions?: readonly DecisionRecord[]
  /** 打开一条决策记录的正文。 */
  readonly onOpenDecision?: (record: DecisionRecord) => void
  /** P7（1.6.0）：运行参数变更记录（新的在前）；不给为空。 */
  readonly runParamChanges?: readonly RunParamChange[]
  /** 「新增规则」：返回是否写入成功。不给时不显示按钮。 */
  readonly onAddRule?: (text: string) => Promise<boolean>
  /** 规则/约定里的链接：打开计划页的运行参数弹窗。 */
  readonly onOpenRunParams?: () => void
  /** 用户规则的原话链接：切到宿主主会话。 */
  readonly onOpenMasterSession?: () => void
  /** 本地时区偏移（分钟），用于「主会话 19:04」这类时刻。 */
  readonly utcOffsetMinutes?: number
}

const MEMORY_CATEGORIES = [
  { id: 'rules', label: '规则' },
  { id: 'decisions', label: '决策' },
  { id: 'conventions', label: '约定与所有权' },
  { id: 'plan-summary', label: '计划摘要' },
  { id: 'changes', label: '变更记录' },
] as const
type MemoryCategoryId = (typeof MEMORY_CATEGORIES)[number]['id']

/** 设计稿里「强制方式：子代理模型配置」；配置键没有中文名时显示原键。 */
function enforcedByLabel(key: string): string {
  const label = (RUN_PARAM_FIELD_NAMES as Readonly<Record<string, string>>)[key]
  return label === undefined ? key : `${label}配置`
}

/** 机械检查的一句话说明（设计稿只有 require_before 的「合并许可检查项之一」）。 */
function checkLabel(check: PolicyCheck | undefined): string | null {
  if (check === undefined) return null
  if (check.kind === 'require_before') return '合并许可检查项之一'
  if (check.kind === 'forbid_path') return `禁止改 ${check.paths.length} 个路径`
  return '禁止匹配的命令'
}

function formatUtc(at: string): string {
  return `${at.slice(0, 16).replace('T', ' ')} UTC`
}

/** 禁开时段的文案带 `（UTC+8）` 后缀；设计稿这一行只显示时段，时区留在 title 里。 */
function splitBlackoutRule(text: string): string {
  const at = text.lastIndexOf('（UTC')
  return at < 0 ? text : text.slice(0, at)
}

interface OrderedRule {
  readonly rule: RuleView
  readonly ordinal: number
}

/** 规则来源文案：用户 / 面板 / 计划草稿。 */
function ruleSourceText(rule: RuleView, ordinal: number, plan: Plan | undefined, utcOffsetMinutes: number): string {
  if (rule.source.kind === 'user') {
    return `r${ordinal} · 来自你 · 主会话 ${formatClock(rule.policy.createdAt, utcOffsetMinutes)}`
  }
  if (rule.source.kind === 'panel') return `r${ordinal} · 来自你在项目记忆`
  // rule.rev 是规则加入时的 plan 版本（每次 policy 变化 plan.rev 与 policiesRev 同步 +1）；
  // 随计划草稿来的规则没有 add 事件，退回当前 plan.rev。
  return `r${ordinal} · 来自计划 v${rule.rev > 0 ? rule.rev : plan?.rev ?? 1}`
}

/** 卡片悬停说明：创建时间、强制方式、送达、机械检查、原话。 */
function ruleMetaTitle(
  rule: RuleView,
  enforced: boolean,
  check: string | null,
  showDelivery: boolean,
): string {
  return [
    `创建于 ${formatUtc(rule.policy.createdAt)}`,
    enforced ? `强制方式：${enforcedByLabel(rule.policy.enforcedBy ?? '')}` : null,
    showDelivery ? `送达 ${rule.delivered}/${rule.inFlight} 个在跑会话` : null,
    check,
    rule.source.kind === 'user' && rule.source.quote !== null ? `原话：「${rule.source.quote}」` : null,
  ].filter((line) => line !== null).join('\n')
}

/** 规则区共用：视图、计划索引与三个可选入口。 */
interface MemoryContext {
  readonly memory: ProjectMemoryView
  readonly planById: ReadonlyMap<string, Plan>
  readonly latestPoliciesRev: number
  readonly utcOffsetMinutes: number
  readonly onAddRule?: (text: string) => Promise<boolean>
  readonly onOpenRunParams?: () => void
  readonly onOpenMasterSession?: () => void
}

export function ProjectMemory({
  plans,
  memory,
  emptyText,
  decisions = [],
  onOpenDecision,
  runParamChanges = [],
  onAddRule,
  onOpenRunParams,
  onOpenMasterSession,
  utcOffsetMinutes = 0,
}: ProjectMemoryProps): ReactElement {
  const planById = new Map(plans.map((plan) => [plan.planId, plan]))
  const counts: Readonly<Record<MemoryCategoryId, number>> = {
    rules: memory.rules.length + memory.runParamRules.length,
    decisions: decisions.length,
    conventions: memory.conventions.length,
    'plan-summary': memory.planSummaries.length,
    changes: runParamChanges.length,
  }
  const latestPoliciesRev = plans.reduce((max, plan) => Math.max(max, plan.policiesRev), 0)
  const [active, setActive] = useState<MemoryCategoryId>('rules')
  const [addingRule, setAddingRule] = useState(false)
  const mainRef = useRef<HTMLDivElement>(null)

  if (counts.rules === 0 && decisions.length === 0 && runParamChanges.length === 0) {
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

  const memoryContext: MemoryContext = {
    memory,
    planById,
    latestPoliciesRev,
    utcOffsetMinutes,
    onAddRule,
    onOpenRunParams,
    onOpenMasterSession,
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
        <RulesSection ctx={memoryContext} onStartAdd={() => setAddingRule(true)} />
        <DecisionsSection decisions={decisions} onOpenDecision={onOpenDecision} />
        <PlanSummarySection summaries={memory.planSummaries} utcOffsetMinutes={utcOffsetMinutes} />
        <ConventionsSection conventions={memory.conventions} />
        <ChangesSection changes={runParamChanges} />
      </div>

      {addingRule && onAddRule !== undefined ? (
        <AddRuleDialog
          onCancel={() => setAddingRule(false)}
          onSubmit={async (text) => {
            const ok = await onAddRule(text)
            if (ok) setAddingRule(false)
            return ok
          }}
        />
      ) : null}
    </section>
  )
}

function RulesSection({ ctx, onStartAdd }: {
  readonly ctx: MemoryContext
  readonly onStartAdd: () => void
}): ReactElement {
  const { memory, planById, latestPoliciesRev, utcOffsetMinutes, onAddRule, onOpenRunParams, onOpenMasterSession } = ctx
  // 视图里按 createdAt 升序；设计稿新的在前，序号仍按加入顺序 r1、r2…
  const orderedRules: readonly OrderedRule[] = memory.rules
    .map((rule, index) => ({ rule, ordinal: index + 1 }))
    .reverse()
  const rulesCount = memory.rules.length + memory.runParamRules.length
  return (
    <section
      className="cwl-mem-section"
      data-memory-section="rules"
      data-testid="project-memory-section-rules"
      aria-labelledby="cwl-mem-rules"
    >
      <header className="cwl-mem-section-head">
        <h2 className="cwl-mem-h" id="cwl-mem-rules">规则</h2>
        <Chip className="cwl-chip" testId="project-memory-policies-rev">policies r{latestPoliciesRev}</Chip>
        {onAddRule === undefined ? null : (
          <Button className="cwl-btn cwl-mem-add" testId="project-memory-add" onClick={onStartAdd}>
            新增规则
          </Button>
        )}
      </header>
      {rulesCount === 0 ? (
        <p className="cwl-mem-empty">还没有规则。</p>
      ) : (
        <ul className="cwl-mem-cards" data-testid="project-memory-rules">
          {orderedRules.map(({ rule, ordinal }) => (
            <RuleCard
              key={rule.policy.policyId}
              rule={rule}
              ordinal={ordinal}
              plan={planById.get(rule.planId)}
              utcOffsetMinutes={utcOffsetMinutes}
              onOpenMasterSession={onOpenMasterSession}
            />
          ))}
          {memory.runParamRules.map((rule, index) => (
            <RunParamRuleCard
              key={`${rule.field}-${rule.planId ?? 'project'}-${index}`}
              rule={rule}
              index={index}
              onOpenRunParams={onOpenRunParams}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function RuleCard({ rule, ordinal, plan, utcOffsetMinutes, onOpenMasterSession }: {
  readonly rule: RuleView
  readonly ordinal: number
  readonly plan: Plan | undefined
  readonly utcOffsetMinutes: number
  readonly onOpenMasterSession?: () => void
}): ReactElement {
  const enforced = rule.policy.enforcedBy !== null && rule.policy.enforcedBy.trim() !== ''
  const source = rule.source
  const sourceText = ruleSourceText(rule, ordinal, plan, utcOffsetMinutes)
  const check = checkLabel(rule.policy.check)
  const showDelivery = rule.rev > 1 && rule.inFlight > 0
  const showViolations = enforced || rule.violations > 0
  return (
    <li
      className="cwl-card cwl-mem-card"
      data-enforced={enforced ? 'true' : undefined}
      data-testid={`project-memory-policy-${rule.policy.policyId}`}
    >
      <div className="cwl-mem-card-head">
        <p className="cwl-mem-card-title">{rule.policy.text}</p>
        <Chip
          className="cwl-chip"
          tone={enforced ? 'ok' : 'neutral'}
          testId={`project-memory-policy-state-${rule.policy.policyId}`}
        >
          {enforced ? '已强制' : '写在任务契约'}
        </Chip>
      </div>
      <div
        className="cwl-mem-card-meta"
        data-testid={`project-memory-policy-meta-${rule.policy.policyId}`}
        title={ruleMetaTitle(rule, enforced, check, showDelivery)}
      >
        <span>{sourceText}</span>
        {showDelivery && rule.delivered < rule.inFlight ? <span>{`送达 ${rule.delivered}/${rule.inFlight}`}</span> : null}
        {showViolations ? <span>{`违反 ${rule.violations} 次`}</span> : null}
        {source.kind === 'user' && source.quote !== null && onOpenMasterSession !== undefined ? (
          <Button
            variant="ghost"
            className="cwl-btn cwl-memory-link"
            testId={`project-memory-policy-quote-${rule.policy.policyId}`}
            onClick={onOpenMasterSession}
          >
            在主会话中查看
          </Button>
        ) : null}
      </div>
    </li>
  )
}

function RunParamRuleCard({ rule, index, onOpenRunParams }: {
  readonly rule: RunParamRule
  readonly index: number
  readonly onOpenRunParams?: () => void
}): ReactElement {
  return (
    <li
      className="cwl-card cwl-mem-card"
      data-testid={`project-memory-runparam-rule-${index}`}
    >
      <div className="cwl-mem-card-head">
        <p className="cwl-mem-card-title" title={rule.text}>{splitBlackoutRule(rule.text)}</p>
        <Chip className="cwl-chip" tone="ok">已强制</Chip>
      </div>
      <div className="cwl-mem-card-meta">
        <span>{rule.planId === null ? '来自运行参数' : '来自本计划的运行参数'}</span>
        <span>调度器硬约束</span>
        {onOpenRunParams === undefined ? null : (
          <Button
            variant="ghost"
            className="cwl-btn cwl-memory-link"
            testId={`project-memory-runparam-open-${index}`}
            onClick={onOpenRunParams}
          >
            打开运行参数
          </Button>
        )}
      </div>
    </li>
  )
}

function DecisionsSection({ decisions, onOpenDecision }: {
  readonly decisions: readonly DecisionRecord[]
  readonly onOpenDecision?: (record: DecisionRecord) => void
}): ReactElement {
  return (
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
  )
}

function PlanSummarySection({ summaries, utcOffsetMinutes }: {
  readonly summaries: readonly PlanSummary[]
  readonly utcOffsetMinutes: number
}): ReactElement {
  return (
    <section className="cwl-mem-section" data-memory-section="plan-summary" data-testid="project-memory-section-plan-summary">
      <header className="cwl-mem-section-head">
        <h2 className="cwl-mem-h">计划摘要</h2>
      </header>
      {summaries.length === 0 ? (
        <p className="cwl-mem-placeholder">
          计划结束时由插件写入：目标、实际耗时与 token、重规划次数、遗留问题。完整报告进 Artifact Studio。
        </p>
      ) : (
        <ul className="cwl-mem-cards" data-testid="project-memory-plan-summaries">
          {summaries.map((summary) => (
            <PlanSummaryCard key={summary.planId} summary={summary} utcOffsetMinutes={utcOffsetMinutes} />
          ))}
        </ul>
      )}
    </section>
  )
}

function ConventionsSection({ conventions }: {
  readonly conventions: ProjectMemoryView['conventions']
}): ReactElement {
  return (
    <section
      className="cwl-mem-section"
      data-memory-section="conventions"
      data-testid="project-memory-section-conventions"
      aria-labelledby="cwl-mem-conventions"
    >
      <header className="cwl-mem-section-head">
        <h2 className="cwl-mem-h" id="cwl-mem-conventions">约定与所有权</h2>
      </header>
      {conventions.length === 0 ? (
        <p className="cwl-mem-empty" data-testid="project-memory-conventions">还没有约定。</p>
      ) : (
        <ul className="cwl-mem-cards" data-testid="project-memory-conventions">
          {conventions.map((convention) => (
            <li className="cwl-card cwl-mem-card" data-testid={`project-memory-convention-${convention.conventionId}`} key={convention.conventionId}>
              <p className="cwl-mem-card-title">{convention.text}</p>
              {convention.paths.length === 0 ? null : (
                <div className="cwl-mem-card-meta">
                  <span>{convention.paths.join('、')}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ChangesSection({ changes }: {
  readonly changes: readonly RunParamChange[]
}): ReactElement {
  return (
    <section
      className="cwl-mem-section"
      data-memory-section="changes"
      data-testid="project-memory-section-changes"
      aria-labelledby="cwl-mem-changes"
    >
      <header className="cwl-mem-section-head">
        <h2 className="cwl-mem-h" id="cwl-mem-changes">变更记录</h2>
      </header>
      {changes.length === 0 ? (
        <p className="cwl-mem-empty">还没有变更。</p>
      ) : (
        <ul className="cwl-mem-cards" data-testid="project-memory-run-params">
          {changes.map((change, index) => (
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
                <span>{formatUtc(change.at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PlanSummaryCard({ summary, utcOffsetMinutes }: { readonly summary: PlanSummary; readonly utcOffsetMinutes: number }): ReactElement {
  const status = summary.status === 'done' ? '已完成' : '已取消'
  const parts = [
    status,
    `完成于 ${formatClock(summary.finishedAt, utcOffsetMinutes)}`,
    summary.activeMinutes === null ? null : `活跃 ${summary.activeMinutes} 分钟`,
    `${Math.round(summary.tokensUsed / 1000)}k token`,
    `重规划 ${summary.replans} 次`,
    `完成 ${summary.tasksDone} / 取消 ${summary.tasksCancelled}`,
  ].filter((part): part is string => part !== null)
  return (
    <li className="cwl-card cwl-mem-card" data-testid={`project-memory-plan-summary-${summary.planId}`}>
      <p className="cwl-mem-card-title">{summary.goal}</p>
      <div className="cwl-mem-card-meta">
        <span>{parts.join(' · ')}</span>
        {summary.openInboxItemIds.length === 0 ? null : <span>{`遗留 ${summary.openInboxItemIds.length} 项收件箱`}</span>}
      </div>
    </li>
  )
}

/** 新增规则（POST /memory/policies）：设计稿只有按钮，编辑态用原生控件，Esc 关闭。 */
function AddRuleDialog({
  onCancel,
  onSubmit,
}: {
  readonly onCancel: () => void
  readonly onSubmit: (text: string) => Promise<boolean>
}): ReactElement {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const submit = (): void => {
    if (text.trim() === '') {
      setError('规则不能为空。')
      return
    }
    setSaving(true)
    void onSubmit(text).then(
      (ok) => {
        setSaving(false)
        if (!ok) setError('没有可写入的未结束计划。')
      },
      (reason: unknown) => {
        setSaving(false)
        setError('保存失败，请重试。')
        console.error('新增规则失败', reason)
      },
    )
  }

  return (
    <div className="cwl-mem-dialog-layer">
      <div className="cwl-mem-dialog" role="dialog" aria-modal="true" aria-label="新增规则" data-testid="project-memory-add-dialog">
        <h2 className="cwl-mem-dialog-title">新增规则</h2>
        <label className="cwl-mem-dialog-field">
          <span>规则</span>
          <textarea
            ref={inputRef}
            rows={4}
            className="cwl-mem-dialog-input"
            data-testid="project-memory-add-input"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit()
            }}
          />
        </label>
        {error === null ? null : <p className="cwl-mem-dialog-error" role="alert">{error}</p>}
        <div className="cwl-mem-dialog-actions">
          <Button className="cwl-btn" testId="project-memory-add-cancel" onClick={onCancel}>取消</Button>
          <Button className="cwl-btn cwl-btn-primary" testId="project-memory-add-submit" disabled={saving} onClick={submit}>
            {saving ? '保存中…' : '保存'}
          </Button>
        </div>
      </div>
    </div>
  )
}
