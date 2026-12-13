/**
 * P2 运行参数与项目记忆（T-0023）；P7 项目记忆按交互稿重排（T-0049）。
 * 行为：运行参数弹窗（设计稿 docs/design/p7/run-params.png）：报错、蓝点、项目默认、规则锁定；
 * 项目记忆：左侧分类导航 / 窄屏下划线标签、分类计数、点击滚动、规则强制状态、决策打开正文、变更记录。
 * 截图基线：运行参数只读 / 编辑；项目记忆 × 亮 / 暗 × 宽 / 窄（默认、?runparams=1、?decisions=1）。
 * 宽面板用 1920 视口（右侧栏 34% ≈ 653px > 600），窄面板用 1024（≈ 348px），两种导航形态都覆盖。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

const MEMORY_VIEWPORTS = {
  wide: { width: 1920, height: 1080 },
  narrow: { width: 1024, height: 720 },
} as const

const MEMORY_SCENARIOS = [
  { id: 'default', query: '' },
  { id: 'runparams', query: '&runparams=1' },
  { id: 'decisions', query: '&decisions=1' },
] as const

const SHOT_NAME = {
  edit: 'run-params-edit',
  memory: 'project-memory',
} as const

async function openLive(page: Page): Promise<void> {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('panel-run-params')).toBeVisible()
}

test('运行参数弹窗：只从页头图标打开；本计划覆盖的项带蓝点', async ({ page }) => {
  await openLive(page)
  await expect(page.getByTestId('run-params')).toHaveCount(0)
  await page.getByTestId('panel-run-params').click()
  await expect(page.getByTestId('run-params-maxActiveTopics')).toHaveText('2')
  await expect(page.getByTestId('run-params-dot-maxActiveTopics')).toBeVisible()
  await expect(page.getByTestId('run-params-dot-watchdogTickSeconds')).toHaveCount(0)
})

test('运行参数弹窗：关掉后切走再回到计划页，不会自己弹出', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('panel-run-params').click()
  await page.getByTestId('run-params-cancel').click()
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
  await page.getByTestId('panel-tab-activity').click()
  await page.getByTestId('panel-tab-plan').click()
  await expect(page.getByTestId('panel-run-params')).toBeVisible()
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
})

test('运行参数弹窗：非法值保存后行下报错且不关弹窗，改对后保存关闭并由投影事件更新', async ({ page }) => {
  await openLive(page)
  const before = Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))

  await page.getByTestId('panel-run-params').click()
  await expect(page.getByTestId('run-params-dialog')).toBeVisible()
  await expect(page.getByTestId('run-params-scope-plan')).toHaveAttribute('aria-selected', 'true')
  await page.getByTestId('run-params-deadlines.heartbeatMinutes').fill('0')
  await page.getByTestId('run-params-save').click()
  await expect(page.getByTestId('run-params-error-deadlines-heartbeatMinutes')).toHaveText('心跳间隔上限超出允许范围')
  await expect(page.getByTestId('run-params-dialog')).toBeVisible()
  // 被拒的保存不写事件，本地投影的 seq 不变。
  expect(Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))).toBe(before)

  await page.getByTestId('run-params-deadlines.heartbeatMinutes').fill('15')
  await page.getByTestId('run-params-maxActiveTopics-plus').click()
  await expect(page.getByTestId('run-params-maxActiveTopics')).toHaveText('3')
  await page.getByTestId('run-params-save').click()
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
  await page.getByTestId('panel-run-params').click()
  await expect(page.getByTestId('run-params-maxActiveTopics')).toHaveText('3')
  await page.keyboard.press('Escape')
  const after = Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))
  expect(after).toBeGreaterThan(before)
})

test('运行参数弹窗：计划覆盖与项目默认不同的项标蓝点；取消和 Esc 放弃修改', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('panel-run-params').click()
  await expect(page.getByTestId('run-params-dot-maxActiveTopics')).toBeVisible()
  await expect(page.getByTestId('run-params-dot-lowRiskSelfMerge')).toHaveCount(0)
  await page.getByTestId('run-params-lowRiskSelfMerge').click()
  await expect(page.getByTestId('run-params-dot-lowRiskSelfMerge')).toBeVisible()
  await page.getByTestId('run-params-scope-project').click()
  await expect(page.getByTestId('run-params-dot-maxActiveTopics')).toHaveCount(0)
  await page.getByTestId('run-params-cancel').click()
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
  await page.getByTestId('panel-run-params').click()
  await expect(page.getByTestId('run-params-lowRiskSelfMerge')).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
})

test('运行参数弹窗：项目默认（P7），未被本计划覆盖的行跟着变，项目记忆留变更记录', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('panel-run-params').click()
  await page.getByTestId('run-params-scope-project').click()
  await page.getByTestId('run-params-watchdogTickSeconds').fill('120')
  await page.getByTestId('run-params-save').click()
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
  await page.getByTestId('panel-run-params').click()
  await expect(page.getByTestId('run-params-watchdogTickSeconds')).toHaveValue('120')
  await expect(page.getByTestId('run-params-dot-watchdogTickSeconds')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByTestId('panel-tab-activity').click()
  await expect(page.locator('.cwl-act-row', { hasText: '运行参数 · 项目默认' }).first()).toContainText('项目默认运行参数已更新')
  await page.getByTestId('panel-tab-memory').click()
  await expect(page.getByTestId('project-memory-run-params-0')).toContainText('看门狗 tick')
  await expect(page.getByTestId('project-memory-run-params-0')).toContainText('项目默认')
})

test('运行参数弹窗（?runparams=1）：子代理模型被规则 r2 锁定，只读', async ({ page }) => {
  await page.goto('/?hb=0&demo=live&runparams=1')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('panel-run-params').click()
  await expect(page.getByTestId('run-params-lock')).toHaveText('规则 r2')
  await expect(page.getByTestId('run-params-subagentModel')).toBeDisabled()
  await expect(page.getByTestId('run-params-subagentModel')).toHaveValue('deepseek-flash')
  await expect(page.getByTestId('run-params-dot-models.topic')).toBeVisible()
  await expect(page.getByTestId('run-params-autonomy-auto-low')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('run-params-budgets.tokens')).toHaveValue('120')
  await expect(page.getByTestId('run-params-blackoutWindows')).toHaveValue('09:00–12:00')
})

test('项目记忆：分类计数、规则按项目汇总与强制状态', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('panel-tab-memory').click()
  await expect(page.getByTestId('project-memory')).toBeVisible()
  await expect(page.getByTestId('project-memory-count-rules')).toHaveText('1')
  await expect(page.getByTestId('project-memory-count-decisions')).toHaveText('0')
  await expect(page.getByTestId('project-memory-count-conventions')).toHaveText('0')
  await expect(page.getByTestId('project-memory-count-plan-summary')).toHaveText('0')
  await expect(page.getByTestId('project-memory-count-changes')).toHaveText('0')
  await expect(page.getByTestId('project-memory-policies-rev')).toHaveText('policies r1')
  await expect(page.getByTestId('project-memory-policy-policy-1')).toContainText('不要改 docs/protocol.md')
  await expect(page.getByTestId('project-memory-policy-state-policy-1')).toHaveText('写在任务契约')
  await expect(page.getByTestId('project-memory-policy-meta-policy-1')).toContainText('r1 · 来自计划 v')
  // 设计稿的规则行只显示来源；完整创建时间放在 title 里，仍可核对。
  await expect(page.getByTestId('project-memory-policy-meta-policy-1')).toHaveAttribute('title', /2026-12-05 09:16 UTC/)
  await expect(page.getByTestId('project-memory-conventions')).toHaveText('还没有约定。')
  await expect(page.getByTestId('project-memory-section-plan-summary')).toContainText('计划结束时由插件写入')
})

test('项目记忆：点分类滚动到对应区块', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('panel-tab-memory').click()
  await page.getByTestId('project-memory-nav-changes').click()
  await expect(page.getByTestId('project-memory-nav-changes')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('project-memory-section-changes')).toBeInViewport()
  await page.getByTestId('project-memory-nav-rules').click()
  await expect(page.getByTestId('project-memory-section-rules')).toBeInViewport()
})

test('项目记忆（?runparams=1）：policies r2、两条规则 + 禁开时段，r2 已强制并显示强制方式', async ({ page }) => {
  await page.goto('/?hb=0&demo=live&runparams=1')
  await page.getByTestId('panel-tab-memory').click()
  await expect(page.getByTestId('project-memory-count-rules')).toHaveText('3')
  await expect(page.getByTestId('project-memory-count-changes')).toHaveText('2')
  await expect(page.getByTestId('project-memory-policies-rev')).toHaveText('policies r2')
  await expect(page.getByTestId('project-memory-policy-state-r2')).toHaveText('已强制')
  // 卡片只留两行：强制方式、原话收进悬停提示。
  await expect(page.getByTestId('project-memory-policy-meta-r2')).toHaveAttribute('title', /强制方式：子代理模型配置/)
  await expect(page.getByTestId('project-memory-runparam-rule-0')).toContainText('09:00–12:00 不开新会话')
  // 设计稿这一行不显示时区；完整文案（含 UTC+8）留在 title 里，信息不丢。
  await expect(page.getByTestId('project-memory-runparam-rule-0').locator('.cwl-mem-card-title'))
    .toHaveAttribute('title', /（UTC\+8）$/)
  await expect(page.getByTestId('project-memory-run-params-0')).toContainText('主题会话模型')
  await expect(page.getByTestId('project-memory-run-params-1')).toContainText('项目默认')
})

test('项目记忆（?decisions=1）：决策计数与打开正文工作项', async ({ page }) => {
  await page.goto('/?hb=0&demo=live&decisions=1')
  await page.getByTestId('panel-tab-memory').click()
  await expect(page.getByTestId('project-memory-count-decisions')).toHaveText('3')
  await expect(page.getByTestId('project-memory-nav-decisions')).toContainText('决策')
  await page.getByTestId('project-memory-nav-decisions').click()
  await expect(page.getByTestId('project-memory-section-decisions')).toBeInViewport()
  await expect(page.getByTestId('project-memory-decisions').locator('.cwl-memory-item')).toHaveCount(3)
  await expect(page.getByTestId('project-memory-decision-D2')).toContainText('已驳回')
  await expect(page.getByTestId('project-memory-decision-D2')).toContainText('功能')
  await expect(page.getByTestId('project-memory-decision-D2')).toContainText('决策记录（工作项）')
  await page.getByTestId('project-memory-decision-open-D3').click()
  await expect(page.getByTestId('sidebar-tab-work-item:DW3')).toHaveAttribute('aria-selected', 'true')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    for (const state of ['edit'] as const) {
      test(`截图基线：${state} / ${theme} / ${size}`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await page.goto(`/?hb=0&demo=live&runparams=1&theme=${theme}`)
        await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
        await page.getByTestId('panel-run-params').click()
        await expect(page.getByTestId('run-params-save')).toBeVisible()
        await expect(page).toHaveScreenshot(`${SHOT_NAME[state]}-${theme}-${size}.png`, { fullPage: true })
      })
    }
  }
}

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(MEMORY_VIEWPORTS)) {
    for (const scenario of MEMORY_SCENARIOS) {
      test(`截图基线：项目记忆 ${scenario.id} / ${theme} / ${size}`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await page.goto(`/?hb=0&demo=live&theme=${theme}${scenario.query}`)
        await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
        await page.getByTestId('panel-tab-memory').click()
        await expect(page.getByTestId('project-memory')).toBeVisible()
        await expect(page.getByTestId('project-memory-section-rules')).toBeVisible()
        if (scenario.id === 'decisions') {
          await page.getByTestId('project-memory-nav-decisions').click()
          await expect(page.getByTestId('project-memory-section-decisions')).toBeInViewport()
        }
        await page.mouse.move(0, 0)
        await expect(page).toHaveScreenshot(
          scenario.id === 'default'
            ? `${SHOT_NAME.memory}-${theme}-${size}.png`
            : `${SHOT_NAME.memory}-${scenario.id}-${theme}-${size}.png`,
          { fullPage: true },
        )
      })
    }
  }
}
