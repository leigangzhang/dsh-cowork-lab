/**
 * 运行参数卡片（T-0023）：计划页收件箱下方，项目默认 / 本计划覆盖。
 *
 * - 只读：逐行显示 effectiveRunParams(DEFAULT_RUN_PARAMS, plan) 的值；被本计划覆盖的行带「本计划」，
 *   其余带「项目默认」。
 * - 编辑：并发、自治（三选一）、看门狗 tick、三个看门狗时限、轮换软线 / 强制线。
 *   「保存」走模拟的 POST /plans/:planId/run-params（live 里是 createRunParamsCommand.setRunParams）；
 *   返回 issues 时在对应字段下显示一行错误、不关表单；成功后回到只读，值来自事件折叠后的投影。
 *   「取消」放弃修改。
 */
import { useState, type FormEvent, type ReactElement } from 'react'
import {
  AUTONOMY_LEVELS,
  DEFAULT_RUN_PARAMS,
  type Autonomy,
  type Plan,
  type RunParams,
} from '../../../src/protocol/index.ts'
import {
  effectiveRunParams,
  type RunParamIssue,
  type RunParamKey,
  type SetRunParamsResult,
} from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { Card } from '../shared/ui/card.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { Field, Input } from '../shared/ui/field.tsx'

const AUTONOMY_LABEL: Readonly<Record<Autonomy, string>> = {
  manual: '手动',
  'auto-low': '低风险自动',
  auto: '全自动',
}

/** 字段 → 人读标签，用于错误行。 */
const FIELD_LABEL: Readonly<Record<string, string>> = {
  maxActiveTopics: '并发',
  autonomy: '自治',
  watchdogTickSeconds: '看门狗 tick',
  'deadlines.dispatchToStartMinutes': '开工时限',
  'deadlines.heartbeatMinutes': '心跳时限',
  'deadlines.reportGraceMinutes': '汇报宽限',
  'rotation.softTokens': '轮换软线',
  'rotation.hardTokens': '轮换强制线',
  rotation: '轮换线',
}

function formatTokens(tokens: number): string {
  return `${Math.round(tokens / 1000)}k`
}

function issueText(issue: RunParamIssue): string {
  const label = FIELD_LABEL[issue.field] ?? issue.field
  return issue.code === 'out_of_range' ? `${label}超出允许范围` : `${label}不是有效值`
}

/** 覆盖是顶层键：deadlines / rotation 整对象替换，所以子字段共用父键的标记。 */
function overrideKey(field: string): string {
  if (field.startsWith('deadlines.')) return 'deadlines'
  if (field.startsWith('rotation.')) return 'rotation'
  return field
}

interface FormState {
  readonly maxActiveTopics: string
  readonly autonomy: Autonomy
  readonly watchdogTickSeconds: string
  readonly dispatchToStartMinutes: string
  readonly heartbeatMinutes: string
  readonly reportGraceMinutes: string
  readonly softTokens: string
  readonly hardTokens: string
}

function formFrom(params: RunParams): FormState {
  return {
    maxActiveTopics: String(params.maxActiveTopics),
    autonomy: params.autonomy,
    watchdogTickSeconds: String(params.watchdogTickSeconds),
    dispatchToStartMinutes: String(params.deadlines.dispatchToStartMinutes),
    heartbeatMinutes: String(params.deadlines.heartbeatMinutes),
    reportGraceMinutes: String(params.deadlines.reportGraceMinutes),
    softTokens: String(params.rotation.softTokens),
    hardTokens: String(params.rotation.hardTokens),
  }
}

function patchFrom(form: FormState): Partial<RunParams> {
  return {
    maxActiveTopics: Number(form.maxActiveTopics),
    autonomy: form.autonomy,
    watchdogTickSeconds: Number(form.watchdogTickSeconds),
    deadlines: {
      dispatchToStartMinutes: Number(form.dispatchToStartMinutes),
      heartbeatMinutes: Number(form.heartbeatMinutes),
      reportGraceMinutes: Number(form.reportGraceMinutes),
    },
    rotation: {
      softTokens: Number(form.softTokens),
      hardTokens: Number(form.hardTokens),
    },
  }
}

function FieldError({ field, issues }: { readonly field: string; readonly issues: readonly RunParamIssue[] }): ReactElement | null {
  const issue = issues.find((candidate) => candidate.field === field)
  if (issue === undefined) return null
  return (
    <p className="cwl-params-error" data-testid={`run-params-error-${field.replaceAll('.', '-')}`}>{issueText(issue)}</p>
  )
}

function NumericField({
  field,
  label,
  value,
  onValue,
  issues,
}: {
  readonly field: string
  readonly label: string
  readonly value: string
  readonly onValue: (value: string) => void
  readonly issues: readonly RunParamIssue[]
}): ReactElement {
  return (
    <Field className="cwl-params-field" as="label">
      <span className="cwl-params-label">{label}</span>
      <Input className="cwl-input" label={label} testId={`run-params-${field}`} value={value} onValue={onValue} />
      <FieldError field={field} issues={issues} />
    </Field>
  )
}

function ReadOnlyParams({
  plan,
  params,
  overridden,
  onEdit,
}: {
  readonly plan: Plan
  readonly params: RunParams
  readonly overridden: readonly RunParamKey[]
  readonly onEdit: () => void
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
    <Card as="article" className="cwl-card cwl-params" testId="run-params">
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

function RunParamsForm({
  plan,
  params,
  onSave,
  onSaveDefaults,
  onSaved,
  onCancel,
}: {
  readonly plan: Plan
  readonly params: RunParams
  readonly onSave: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
  readonly onSaveDefaults?: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
  readonly onSaved: () => void
  readonly onCancel: () => void
}): ReactElement {
  const [form, setForm] = useState<FormState>(() => formFrom(params))
  const [issues, setIssues] = useState<readonly RunParamIssue[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)

  const save = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    await submitWith(onSave)
  }

  async function submitWith(command: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>): Promise<void> {
    setSaveError(null)
    try {
      const result = await command(patchFrom(form))
      if (!result.ok) {
        setIssues(result.issues)
        return
      }
      setIssues([])
      onSaved()
    } catch (error) {
      console.error('保存运行参数失败', error)
      setSaveError('保存失败，请稍后重试。')
    }
  }

  return (
    <Card as="article" className="cwl-card cwl-params" testId="run-params">
      <div className="cwl-params-h">
        <span className="cwl-params-title">运行参数</span>
        <span className="cwl-params-plan" data-testid="run-params-plan" title={plan.goal}>{plan.goal}</span>
        <span className="cwl-params-editing">编辑中</span>
      </div>
      <form className="cwl-params-form" onSubmit={(event) => { void save(event) }}>
        <div className="cwl-params-grid">
          <NumericField
            field="maxActiveTopics"
            label="并发"
            value={form.maxActiveTopics}
            onValue={(value) => setForm((state) => ({ ...state, maxActiveTopics: value }))}
            issues={issues}
          />
          <Field className="cwl-params-field cwl-params-field-wide" role="group" label="自治">
            <span className="cwl-params-label">自治</span>
            <div className="cwl-params-segments">
              {AUTONOMY_LEVELS.map((level) => (
                <Button
                  key={level}
                  className="cwl-btn"
                  variant={form.autonomy === level ? 'primary' : 'secondary'}
                  ariaPressed={form.autonomy === level}
                  testId={`run-params-autonomy-${level}`}
                  onClick={() => setForm((state) => ({ ...state, autonomy: level }))}
                >
                  {AUTONOMY_LABEL[level]}
                </Button>
              ))}
            </div>
            <FieldError field="autonomy" issues={issues} />
          </Field>
          <NumericField
            field="watchdogTickSeconds"
            label="看门狗 tick（秒）"
            value={form.watchdogTickSeconds}
            onValue={(value) => setForm((state) => ({ ...state, watchdogTickSeconds: value }))}
            issues={issues}
          />
          <NumericField
            field="deadlines.dispatchToStartMinutes"
            label="开工时限（分钟）"
            value={form.dispatchToStartMinutes}
            onValue={(value) => setForm((state) => ({ ...state, dispatchToStartMinutes: value }))}
            issues={issues}
          />
          <NumericField
            field="deadlines.heartbeatMinutes"
            label="心跳时限（分钟）"
            value={form.heartbeatMinutes}
            onValue={(value) => setForm((state) => ({ ...state, heartbeatMinutes: value }))}
            issues={issues}
          />
          <NumericField
            field="deadlines.reportGraceMinutes"
            label="汇报宽限（分钟）"
            value={form.reportGraceMinutes}
            onValue={(value) => setForm((state) => ({ ...state, reportGraceMinutes: value }))}
            issues={issues}
          />
          <NumericField
            field="rotation.softTokens"
            label="轮换软线（token）"
            value={form.softTokens}
            onValue={(value) => setForm((state) => ({ ...state, softTokens: value }))}
            issues={issues}
          />
          <NumericField
            field="rotation.hardTokens"
            label="轮换强制线（token）"
            value={form.hardTokens}
            onValue={(value) => setForm((state) => ({ ...state, hardTokens: value }))}
            issues={issues}
          />
        </div>
        <FieldError field="rotation" issues={issues} />
        {saveError === null ? null : <p className="cwl-params-error" role="alert">{saveError}</p>}
        <div className="cwl-params-actions">
          <Button className="cwl-btn" variant="primary" type="submit" testId="run-params-save">保存</Button>
          {onSaveDefaults === undefined ? null : (
            <Button
              className="cwl-btn"
              variant="secondary"
              testId="run-params-save-defaults"
              onClick={() => void submitWith(onSaveDefaults)}
            >
              存为项目默认
            </Button>
          )}
          <Button className="cwl-btn" variant="secondary" testId="run-params-cancel" onClick={onCancel}>取消</Button>
        </div>
      </form>
    </Card>
  )
}

export interface RunParamsCardProps {
  readonly plan: Plan
  readonly onSave: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
  /** P7：项目级默认（缺省 DEFAULT_RUN_PARAMS）。 */
  readonly defaults?: RunParams
  /** P7：「存为项目默认」；不给就不显示这个按钮。 */
  readonly onSaveDefaults?: (patch: Partial<RunParams>) => Promise<SetRunParamsResult>
}

export function RunParamsCard({ plan, onSave, defaults = DEFAULT_RUN_PARAMS, onSaveDefaults }: RunParamsCardProps): ReactElement {
  const { params, overridden } = effectiveRunParams(defaults, plan)
  const [editing, setEditing] = useState(false)
  if (!editing) {
    return <ReadOnlyParams plan={plan} params={params} overridden={overridden} onEdit={() => setEditing(true)} />
  }
  return (
    <RunParamsForm
      plan={plan}
      params={params}
      onSave={onSave}
      {...(onSaveDefaults === undefined ? {} : { onSaveDefaults })}
      onSaved={() => setEditing(false)}
      onCancel={() => setEditing(false)}
    />
  )
}
