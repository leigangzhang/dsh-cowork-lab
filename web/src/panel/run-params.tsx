/**
 * 运行参数卡片（T-0023）：计划页收件箱下方，项目默认 / 本计划覆盖。
 *
 * - 只读：逐行显示 effectiveRunParams(DEFAULT_RUN_PARAMS, plan) 的值；被本计划覆盖的行带「本计划」，
 *   其余带「项目默认」。
 * - 编辑（P7，1.6.0，严格按设计稿 docs/design/p7/run-params.png）：「编辑」打开弹窗，顶部分段切换「项目默认 /
 *   计划 v<rev> 覆盖」，计划覆盖下与项目默认不同的项标蓝点。五个区块：并发与时段、模型、自治与合并、预算、看门狗与上下文
 *   （看门狗 tick 用户定保留，放在最后一个区块第一行）。token 预算按「万」、墙钟按「小时」、轮换线按「k」输入。
 *   子代理模型被项目记忆里 enforcedBy = 'subagentModel' 的规则锁定时只读，并显示规则号。
 *   「保存」只交改了的顶层键：计划覆盖走 POST /plans/:planId/run-params，项目默认走 POST /run-params/defaults；
 *   返回 issues 时在对应行下显示一行错误、不关弹窗；成功后关闭，值来自事件折叠后的投影。「取消」、关闭或 Esc 放弃修改。
 */
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import {
  AUTONOMY_LEVELS,
  DEFAULT_RUN_PARAMS,
  MODEL_PROFILE_DEFAULT,
  ROUTER_EFFORTS,
  type Autonomy,
  type Plan,
  type RouterEffort,
  type RunParams,
  type TimeWindow,
} from '../../../src/protocol/index.ts'
import {
  RUN_PARAM_FIELD_NAMES,
  RUN_PARAM_KEYS,
  changedRunParamFields,
  effectiveRunParams,
  type RunParamField,
  type RunParamIssue,
  type RunParamKey,
  type SetRunParamsResult,
} from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Card } from '../shared/ui/card.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { Input } from '../shared/ui/field.tsx'
import { IconButton } from '../shared/ui/icon-button.tsx'

const AUTONOMY_LABEL: Readonly<Record<Autonomy, string>> = {
  manual: '手动',
  'auto-low': '低风险自动',
  auto: '全自动',
}

/** 字段 → 人读标签，用于错误行（字段表之外的父键单列）。 */
const FIELD_LABEL: Readonly<Record<string, string>> = { ...RUN_PARAM_FIELD_NAMES, rotation: '轮换线' }

function formatTokens(tokens: number): string {
  return `${Math.round(tokens / 1000)}k`
}

function issueText(issue: RunParamIssue): string {
  const label = FIELD_LABEL[issue.field.replace(/\[\d+\]$/, '')] ?? issue.field
  return issue.code === 'out_of_range' ? `${label}超出允许范围` : `${label}不是有效值`
}

/** 覆盖是顶层键：deadlines / rotation 整对象替换，所以子字段共用父键的标记。 */
function overrideKey(field: string): string {
  if (field.startsWith('deadlines.')) return 'deadlines'
  if (field.startsWith('rotation.')) return 'rotation'
  return field
}

function ReadOnlyParams({
  plan,
  params,
  overridden,
  onEdit,
  summaryOnly = false,
}: {
  readonly plan: Plan
  readonly params: RunParams
  readonly overridden: readonly RunParamKey[]
  readonly onEdit: () => void
  readonly summaryOnly?: boolean
}): ReactElement {
  const overriddenKeys = new Set<string>(overridden)
  const rows = [
    { field: 'maxActiveTopics', label: '并发', value: `${params.maxActiveTopics} 个在途任务` },
    { field: 'autonomy', label: '自治', value: AUTONOMY_LABEL[params.autonomy] },
    { field: 'watchdogTickSeconds', label: '看门狗 tick', value: `${params.watchdogTickSeconds} 秒` },
    { field: 'deadlines.dispatchToStartMinutes', label: '开工时限', value: `${params.deadlines.dispatchToStartMinutes} 分钟` },
    { field: 'deadlines.heartbeatMinutes', label: '心跳时限', value: `${params.deadlines.heartbeatMinutes} 分钟` },
    { field: 'deadlines.reportGraceMinutes', label: '汇报宽限', value: `${params.deadlines.reportGraceMinutes} 分钟` },
    { field: 'rotation.softTokens', label: '轮换软线', value: `${formatTokens(params.rotation.softTokens)} tokens` },
    { field: 'rotation.hardTokens', label: '轮换强制线', value: `${formatTokens(params.rotation.hardTokens)} tokens` },
  ] as const

  return (
    <Card as="article" className="cwl-card cwl-params" testId="run-params" data={summaryOnly ? { 'data-collapsed': 'true' } : undefined}>
      <div className="cwl-params-h">
        <span className="cwl-params-title">运行参数</span>
        <span className="cwl-params-plan" data-testid="run-params-plan" title={plan.goal}>{plan.goal}</span>
        <Button className="cwl-btn" variant="ghost" testId="run-params-edit" onClick={onEdit}>编辑</Button>
      </div>
      <ul className="cwl-params-rows">
        {rows.map((row) => {
          const local = overriddenKeys.has(overrideKey(row.field))
          return (
            <li className="cwl-params-row" data-testid={`run-params-row-${row.field}`} key={row.field}>
              <span className="cwl-params-label">{row.label}</span>
              <span className="cwl-params-value">{row.value}</span>
              <Chip className="cwl-chip" tone={local ? 'accent' : 'neutral'} testId={`run-params-source-${row.field}`}>
                {local ? '本计划' : '项目默认'}
              </Chip>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

type Scope = 'project' | 'plan'

/** 模型下拉的选项；当前值不在表里时追加在末尾。 */
const MODEL_CHOICES: readonly { readonly value: string; readonly label: string }[] = [
  { value: MODEL_PROFILE_DEFAULT, label: '跟随 profile 默认' },
  { value: 'deepseek-pro', label: 'deepseek-pro' },
  { value: 'deepseek-flash', label: 'deepseek-flash' },
]

const AUTONOMY_SEGMENT: Readonly<Record<Autonomy, string>> = { manual: '手动', 'auto-low': 'auto-low', auto: '全自动' }
const AUTONOMY_HINT: Readonly<Record<Autonomy, string>> = {
  manual: '手动：计划与补丁都进收件箱等你批准',
  'auto-low': 'auto-low：低风险自动批准，改关键路径或高敏感路径仍进收件箱',
  auto: '全自动：计划与补丁直接生效；没有 token 预算时仍进收件箱',
}

const PEAK_DEFAULT = '09:00–12:00'

interface Draft {
  readonly maxActiveTopics: number
  readonly featureBindsTopic: boolean
  readonly peakOn: boolean
  readonly peak: string
  readonly planner: string
  readonly topic: string
  readonly reviewer: string
  readonly subagentModel: string
  readonly routerModel: string
  readonly routerEffort: RouterEffort
  readonly autonomy: Autonomy
  readonly lowRiskSelfMerge: boolean
  readonly tokens: string
  readonly wallHours: string
  readonly maxReplans: string
  readonly dispatch: string
  readonly heartbeat: string
  readonly grace: string
  readonly tick: string
  readonly soft: string
  readonly hard: string
}

function trimNumber(value: number): string {
  return String(Math.round(value * 100) / 100)
}

function draftFrom(params: RunParams): Draft {
  const first = params.blackoutWindows[0]
  return {
    maxActiveTopics: params.maxActiveTopics,
    featureBindsTopic: params.featureBindsTopic,
    peakOn: first !== undefined,
    peak: first === undefined ? PEAK_DEFAULT : `${first.from}–${first.to}`,
    planner: params.models.planner,
    topic: params.models.topic,
    reviewer: params.models.reviewer,
    subagentModel: params.subagentModel,
    routerModel: params.router.model,
    routerEffort: params.router.effort,
    autonomy: params.autonomy,
    lowRiskSelfMerge: params.lowRiskSelfMerge,
    tokens: params.budgets.tokens === null ? '' : trimNumber(params.budgets.tokens / 10_000),
    wallHours: params.budgets.wallClockMinutes === null ? '' : trimNumber(params.budgets.wallClockMinutes / 60),
    maxReplans: String(params.budgets.maxReplans),
    dispatch: String(params.deadlines.dispatchToStartMinutes),
    heartbeat: String(params.deadlines.heartbeatMinutes),
    grace: String(params.deadlines.reportGraceMinutes),
    tick: String(params.watchdogTickSeconds),
    soft: trimNumber(params.rotation.softTokens / 1000),
    hard: trimNumber(params.rotation.hardTokens / 1000),
  }
}

/** 空串 → null；否则按倍数换算（非数字留 NaN，交给 validateRunParams 报错）。 */
function scaled(text: string, factor: number): number | null {
  if (text.trim() === '') return null
  return Math.round(Number(text) * factor)
}

function parsePeak(text: string): TimeWindow {
  const [from = '', to = ''] = text.split(/[–—~-]/).map((part) => part.trim())
  return { from, to }
}

function paramsFrom(draft: Draft, base: RunParams): RunParams {
  return {
    ...base,
    maxActiveTopics: draft.maxActiveTopics,
    featureBindsTopic: draft.featureBindsTopic,
    blackoutWindows: draft.peakOn ? [parsePeak(draft.peak), ...base.blackoutWindows.slice(1)] : [],
    models: { ...base.models, planner: draft.planner, topic: draft.topic, reviewer: draft.reviewer },
    subagentModel: draft.subagentModel,
    router: { model: draft.routerModel, effort: draft.routerEffort },
    autonomy: draft.autonomy,
    lowRiskSelfMerge: draft.lowRiskSelfMerge,
    budgets: {
      ...base.budgets,
      tokens: scaled(draft.tokens, 10_000),
      wallClockMinutes: scaled(draft.wallHours, 60),
      maxReplans: Number(draft.maxReplans),
    },
    watchdogTickSeconds: Number(draft.tick),
    deadlines: {
      dispatchToStartMinutes: Number(draft.dispatch),
      heartbeatMinutes: Number(draft.heartbeat),
      reportGraceMinutes: Number(draft.grace),
    },
    rotation: { softTokens: scaled(draft.soft, 1000) ?? Number.NaN, hardTokens: scaled(draft.hard, 1000) ?? Number.NaN },
  }
}

/** 只交改了的顶层键。 */
function patchBetween(before: RunParams, after: RunParams): Partial<RunParams> {
  const patch: Partial<RunParams> = {}
  for (const key of RUN_PARAM_KEYS) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) Object.assign(patch, { [key]: after[key] })
  }
  return patch
}

function Dot({ field, on }: { readonly field: string; readonly on: boolean }): ReactElement | null {
  if (!on) return null
  return <span className="cwl-rp-dot" data-testid={`run-params-dot-${field}`} aria-label="本计划覆盖" />
}

function Row({
  title,
  hint,
  dot,
  extra,
  children,
  testId,
}: {
  readonly title: string
  readonly hint?: string
  readonly dot?: ReactElement | null
  readonly extra?: ReactElement | null
  readonly children: ReactNode
  readonly testId: string
}): ReactElement {
  return (
    <div className="cwl-rp-row" data-testid={testId}>
      <div className="cwl-rp-text">
        <span className="cwl-rp-title">{title}{extra}{dot}</span>
        {hint === undefined ? null : <span className="cwl-rp-hint">{hint}</span>}
      </div>
      <div className="cwl-rp-control">{children}</div>
    </div>
  )
}

function Switch({ checked, label, testId, onChange }: {
  readonly checked: boolean
  readonly label: string
  readonly testId: string
  readonly onChange: (checked: boolean) => void
}): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="cwl-rp-switch"
      data-testid={testId}
      onClick={() => onChange(!checked)}
    >
      <span className="cwl-rp-knob" />
    </button>
  )
}

function Select<T extends string>({ value, options, label, testId, disabled = false, onChange, wide = true, tiny = false }: {
  readonly value: T
  readonly options: readonly { readonly value: T; readonly label: string }[]
  readonly label: string
  readonly testId: string
  readonly disabled?: boolean
  readonly wide?: boolean
  /** 路由档位比模型下拉窄一档（设计稿 76px）。 */
  readonly tiny?: boolean
  readonly onChange: (value: T) => void
}): ReactElement {
  const all = options.some((option) => option.value === value) ? options : [...options, { value, label: value }]
  return (
    <select
      className={wide ? 'cwl-rp-select' : `cwl-rp-select cwl-rp-select-${tiny ? 'tiny' : 'narrow'}`}
      aria-label={label}
      data-testid={testId}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {all.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  )
}

function NumberBox({ value, label, unit, testId, onValue }: {
  readonly value: string
  readonly label: string
  readonly unit: string
  readonly testId: string
  readonly onValue: (value: string) => void
}): ReactElement {
  return (
    <>
      <Input className="cwl-rp-number" label={label} testId={testId} value={value} onValue={onValue} />
      <span className="cwl-rp-unit">{unit}</span>
    </>
  )
}

function RunParamsDialog({
  plan,
  defaults,
  onSave,
  onSaveDefaults,
  onClose,
}: {
  readonly plan: Plan
  readonly defaults: RunParams
  readonly onSave: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
  readonly onSaveDefaults?: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
  readonly onClose: () => void
}): ReactElement {
  const effective = effectiveRunParams(defaults, plan).params
  const [scope, setScope] = useState<Scope>('plan')
  const [drafts, setDrafts] = useState<Readonly<Record<Scope, Draft>>>(() => ({
    project: draftFrom(defaults),
    plan: draftFrom(effective),
  }))
  const [issues, setIssues] = useState<readonly RunParamIssue[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    dialogRef.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const draft = drafts[scope]
  const base = scope === 'project' ? defaults : effective
  const next = paramsFrom(draft, base)
  const set = (patch: Partial<Draft>): void => setDrafts((state) => ({ ...state, [scope]: { ...state[scope], ...patch } }))
  const lock = plan.policies.find((policy) => policy.enforcedBy === 'subagentModel') ?? null
  const overridden = new Set<string>(scope === 'plan' ? changedRunParamFields(defaults, next) : [])
  const dot = (field: RunParamField): ReactElement | null => <Dot field={field} on={overridden.has(field)} />
  const error = (...fields: readonly string[]): ReactElement | null => {
    const issue = issues.find((candidate) => fields.some((field) => candidate.field === field || candidate.field.startsWith(`${field}[`)))
    if (issue === undefined) return null
    return <p className="cwl-params-error" data-testid={`run-params-error-${issue.field.replace(/\[\d+\]/, '').replaceAll('.', '-')}`}>{issueText(issue)}</p>
  }

  const save = async (): Promise<void> => {
    setSaveError(null)
    const command = scope === 'project' ? onSaveDefaults : onSave
    if (command === undefined) return
    const patch = patchBetween(base, next)
    try {
      const result = await command(patch)
      if (!result.ok) {
        setIssues(result.issues)
        return
      }
      setIssues([])
      onClose()
    } catch (reason) {
      console.error('保存运行参数失败', reason)
      setSaveError('保存失败，请稍后重试。')
    }
  }

  const models = (role: 'planner' | 'topic' | 'reviewer'): ReactElement => (
    <Select value={draft[role]} options={MODEL_CHOICES} label={`${role} 模型`} testId={`run-params-models.${role}`} onChange={(value) => set({ [role]: value })} />
  )

  return (
    <div className="cwl-rp-scrim" data-testid="run-params-scrim">
      <div
        className="cwl-rp-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="运行参数"
        tabIndex={-1}
        ref={dialogRef}
        data-testid="run-params-dialog"
      >
        <div className="cwl-rp-head">
          <h2 className="cwl-rp-heading">运行参数</h2>
          <IconButton className="cwl-icon-btn cwl-rp-close" label="关闭" testId="run-params-close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </IconButton>
        </div>
        <div className="cwl-rp-scope">
          <div className="cwl-rp-seg" role="tablist" aria-label="作用范围">
            {(['project', 'plan'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={scope === value}
                className="cwl-rp-seg-btn"
                data-testid={`run-params-scope-${value}`}
                disabled={value === 'project' && onSaveDefaults === undefined}
                onClick={() => {
                  setScope(value)
                  setIssues([])
                }}
              >
                {value === 'project' ? '项目默认' : `计划 v${plan.rev} 覆盖`}
              </button>
            ))}
          </div>
          <span className="cwl-rp-scope-hint">覆盖项标蓝点；未改的沿用项目默认</span>
        </div>

        <div className="cwl-rp-body">
          <section className="cwl-rp-section" aria-label="并发与时段">
            <h3 className="cwl-rp-section-h">并发与时段</h3>
            <Row title="最大并行主题" hint="调度器的并发槽位；写集合相交的任务仍会串行" dot={dot('maxActiveTopics')} testId="run-params-row-edit-maxActiveTopics">
              <div className="cwl-rp-stepper">
                <IconButton className="cwl-icon-btn cwl-rp-step" label="减少" testId="run-params-maxActiveTopics-minus" disabled={draft.maxActiveTopics <= 1} onClick={() => set({ maxActiveTopics: draft.maxActiveTopics - 1 })}>−</IconButton>
                <span className="cwl-rp-step-value" data-testid="run-params-maxActiveTopics">{draft.maxActiveTopics}</span>
                <IconButton className="cwl-icon-btn cwl-rp-step" label="增加" testId="run-params-maxActiveTopics-plus" disabled={draft.maxActiveTopics >= 10} onClick={() => set({ maxActiveTopics: draft.maxActiveTopics + 1 })}>+</IconButton>
              </div>
            </Row>
            {error('maxActiveTopics')}
            <Row title="一个 Feature 绑定一个主题" hint="Feature 内任务在同一会话里串行，复用上下文" dot={dot('featureBindsTopic')} testId="run-params-row-edit-featureBindsTopic">
              <Switch checked={draft.featureBindsTopic} label="一个 Feature 绑定一个主题" testId="run-params-featureBindsTopic" onChange={(value) => set({ featureBindsTopic: value })} />
            </Row>
            <Row title="高峰时段不开新会话" hint="已开工的会话不受影响" dot={dot('blackoutWindows')} testId="run-params-row-edit-blackoutWindows">
              <Input className="cwl-rp-time" label="高峰时段" testId="run-params-blackoutWindows" value={draft.peak} disabled={!draft.peakOn} onValue={(value) => set({ peak: value })} />
              <Switch checked={draft.peakOn} label="高峰时段不开新会话" testId="run-params-peak" onChange={(value) => set({ peakOn: value })} />
            </Row>
            {error('blackoutWindows')}
          </section>

          <section className="cwl-rp-section" aria-label="模型">
            <h3 className="cwl-rp-section-h">模型</h3>
            <Row title="规划器（master 的子代理）" hint="出计划和补丁；只读工具" dot={dot('models.planner')} testId="run-params-row-edit-planner">{models('planner')}</Row>
            <Row title="主题会话" hint="新建或轮换的会话生效" dot={dot('models.topic')} testId="run-params-row-edit-topic">{models('topic')}</Row>
            <Row
              title="子代理（reviewer 除外）"
              hint={lock === null ? '未被规则锁定，可直接改' : '由项目记忆的规则锁定，修改请改规则'}
              extra={lock === null ? null : <span className="cwl-rp-rule" data-testid="run-params-lock">规则 {lock.policyId}</span>}
              dot={lock === null ? dot('subagentModel') : null}
              testId="run-params-row-edit-subagentModel"
            >
              <Select value={draft.subagentModel} options={MODEL_CHOICES} label="子代理模型" testId="run-params-subagentModel" disabled={lock !== null} onChange={(value) => set({ subagentModel: value })} />
            </Row>
            <Row title="reviewer" hint="独立评审，全新上下文" dot={dot('models.reviewer')} testId="run-params-row-edit-reviewer">{models('reviewer')}</Row>
            <Row title="路由兜底判断" hint="打分不确定时的一次短调用" dot={overridden.has('router.model') || overridden.has('router.effort') ? <Dot field="router" on /> : null} testId="run-params-row-edit-router">
              <Select value={draft.routerModel} options={MODEL_CHOICES} label="路由兜底模型" testId="run-params-router.model" wide={false} onChange={(value) => set({ routerModel: value })} />
              <Select
                value={draft.routerEffort}
                options={ROUTER_EFFORTS.map((effort) => ({ value: effort, label: effort }))}
                label="路由兜底档位"
                testId="run-params-router.effort"
                wide={false}
                tiny
                onChange={(value) => set({ routerEffort: value })}
              />
            </Row>
            {error('models', 'subagentModel', 'router')}
          </section>

          <section className="cwl-rp-section" aria-label="自治与合并">
            <h3 className="cwl-rp-section-h">自治与合并</h3>
            <Row title="计划与补丁的批准" hint={AUTONOMY_HINT[draft.autonomy]} dot={dot('autonomy')} testId="run-params-row-edit-autonomy">
              <div className="cwl-rp-seg cwl-rp-seg-small" role="radiogroup" aria-label="计划与补丁的批准">
                {AUTONOMY_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={draft.autonomy === level}
                    className="cwl-rp-seg-btn"
                    data-testid={`run-params-autonomy-${level}`}
                    onClick={() => set({ autonomy: level })}
                  >
                    {AUTONOMY_SEGMENT[level]}
                  </button>
                ))}
              </div>
            </Row>
            <Row title="低敏感合并由主题自行完成" hint="需在写集合内、门禁全绿、当前 head 评审通过" dot={dot('lowRiskSelfMerge')} testId="run-params-row-edit-lowRiskSelfMerge">
              <Switch checked={draft.lowRiskSelfMerge} label="低敏感合并由主题自行完成" testId="run-params-lowRiskSelfMerge" onChange={(value) => set({ lowRiskSelfMerge: value })} />
            </Row>
          </section>

          <section className="cwl-rp-section" aria-label="预算">
            <h3 className="cwl-rp-section-h">预算</h3>
            <Row title="token 预算" dot={dot('budgets.tokens')} testId="run-params-row-edit-tokens">
              <NumberBox value={draft.tokens} label="token 预算（万）" unit="万" testId="run-params-budgets.tokens" onValue={(value) => set({ tokens: value })} />
            </Row>
            {error('budgets.tokens')}
            <Row title="墙钟预算" dot={dot('budgets.wallClockMinutes')} testId="run-params-row-edit-wallClock">
              <NumberBox value={draft.wallHours} label="墙钟预算（小时）" unit="小时" testId="run-params-budgets.wallClockMinutes" onValue={(value) => set({ wallHours: value })} />
            </Row>
            {error('budgets.wallClockMinutes')}
            <Row title="重规划上限" hint="超出后停止自动处置，交给你" dot={dot('budgets.maxReplans')} testId="run-params-row-edit-maxReplans">
              <NumberBox value={draft.maxReplans} label="重规划上限（次）" unit="次" testId="run-params-budgets.maxReplans" onValue={(value) => set({ maxReplans: value })} />
            </Row>
            {error('budgets.maxReplans')}
          </section>

          <section className="cwl-rp-section" aria-label="看门狗与上下文">
            <h3 className="cwl-rp-section-h">看门狗与上下文</h3>
            <Row title="投递到开工" dot={dot('deadlines.dispatchToStartMinutes')} testId="run-params-row-edit-dispatch">
              <NumberBox value={draft.dispatch} label="投递到开工（分钟）" unit="分钟" testId="run-params-deadlines.dispatchToStartMinutes" onValue={(value) => set({ dispatch: value })} />
            </Row>
            {error('deadlines.dispatchToStartMinutes')}
            <Row title="心跳间隔上限" hint="审批挂起期间暂停计时" dot={dot('deadlines.heartbeatMinutes')} testId="run-params-row-edit-heartbeat">
              <NumberBox value={draft.heartbeat} label="心跳间隔上限（分钟）" unit="分钟" testId="run-params-deadlines.heartbeatMinutes" onValue={(value) => set({ heartbeat: value })} />
            </Row>
            {error('deadlines.heartbeatMinutes')}
            <Row title="上报宽限" hint="空闲后未上报，先自动询问一次" dot={dot('deadlines.reportGraceMinutes')} testId="run-params-row-edit-grace">
              <NumberBox value={draft.grace} label="上报宽限（分钟）" unit="分钟" testId="run-params-deadlines.reportGraceMinutes" onValue={(value) => set({ grace: value })} />
            </Row>
            {error('deadlines.reportGraceMinutes')}
            <Row title="上下文轮换 / 强制轮换" dot={overridden.has('rotation.softTokens') || overridden.has('rotation.hardTokens') ? <Dot field="rotation" on /> : null} testId="run-params-row-edit-rotation">
              <Input className="cwl-rp-number" label="上下文轮换（k）" testId="run-params-rotation.softTokens" value={draft.soft} onValue={(value) => set({ soft: value })} />
              <NumberBox value={draft.hard} label="强制轮换（k）" unit="k" testId="run-params-rotation.hardTokens" onValue={(value) => set({ hard: value })} />
            </Row>
            {error('rotation.softTokens', 'rotation.hardTokens', 'rotation')}
            {/* 设计稿没有这一项；功能保留在区块末尾，避免挪动设计稿已有的各行。 */}
            <Row title="看门狗 tick" hint="看门狗多久巡检一次" dot={dot('watchdogTickSeconds')} testId="run-params-row-edit-tick">
              <NumberBox value={draft.tick} label="看门狗 tick（秒）" unit="秒" testId="run-params-watchdogTickSeconds" onValue={(value) => set({ tick: value })} />
            </Row>
            {error('watchdogTickSeconds')}
          </section>
        </div>

        <div className="cwl-rp-foot">
          <p className="cwl-rp-foot-note">保存后写入 .dsh-cowork/config.json，并在项目记忆留一条变更记录。新派发的任务生效，在跑任务只补发变更。</p>
          {saveError === null ? null : <p className="cwl-params-error" role="alert">{saveError}</p>}
          <Button className="cwl-btn cwl-rp-cancel" variant="secondary" testId="run-params-cancel" onClick={onClose}>取消</Button>
          <Button className="cwl-btn cwl-rp-save" variant="primary" testId="run-params-save" onClick={() => void save()}>保存</Button>
        </div>
      </div>
    </div>
  )
}

export interface RunParamsCardProps {
  readonly plan: Plan
  readonly onSave: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
  /** P7：项目级默认（缺省 DEFAULT_RUN_PARAMS）。 */
  readonly defaults?: RunParams
  /** P7：「存为项目默认」；不给就不显示这个按钮。 */
  readonly onSaveDefaults?: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
  /** 项目记忆「打开运行参数」：递增的请求编号，变化时打开编辑弹窗。 */
  readonly openRequest?: number
  /** 请求已处理：调用方把 openRequest 归零，避免下次挂载再弹。 */
  readonly onOpenRequestHandled?: () => void
  /** 面板头部的设置按钮：数字变化时打开弹窗（运行总览把设置入口放在页头）。 */
  readonly openSignal?: number
  /** 运行总览把设置入口放在页头：页内只留标题行，明细在「编辑」弹窗里。 */
  readonly summaryOnly?: boolean
}

export function RunParamsCard({
  plan,
  onSave,
  defaults = DEFAULT_RUN_PARAMS,
  onSaveDefaults,
  openRequest = 0,
  onOpenRequestHandled,
  openSignal = 0,
  summaryOnly = false,
}: RunParamsCardProps): ReactElement {
  const { params, overridden } = effectiveRunParams(defaults, plan)
  const [editing, setEditing] = useState(false)
  const close = useCallback(() => setEditing(false), [])
  useEffect(() => {
    if (openSignal > 0) setEditing(true)
  }, [openSignal])
  useEffect(() => {
    if (openRequest <= 0) return
    setEditing(true)
    onOpenRequestHandled?.()
  }, [openRequest, onOpenRequestHandled])
  return (
    <>
      <ReadOnlyParams plan={plan} params={params} overridden={overridden} onEdit={() => setEditing(true)} summaryOnly={summaryOnly} />
      {editing ? (
        <RunParamsDialog
          plan={plan}
          defaults={defaults}
          onSave={onSave}
          {...(onSaveDefaults === undefined ? {} : { onSaveDefaults })}
          onClose={close}
        />
      ) : null}
    </>
  )
}
