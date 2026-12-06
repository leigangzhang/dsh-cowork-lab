/**
 * P2 运行参数与项目记忆（T-0023）：?demo=live 的本地投影。
 * 行为：覆盖行标记；P7 运行参数弹窗（设计稿 docs/design/p7/run-params.png）：报错、蓝点、项目默认、规则锁定；
 * 项目记忆按计划列出 policy。
 * 截图基线：运行参数只读 / 编辑、项目记忆 × 亮 / 暗 × 宽 / 窄。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

const SHOT_NAME = {
  read: 'run-params-read',
  edit: 'run-params-edit',
  memory: 'project-memory',
} as const

async function openLive(page: Page): Promise<void> {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('run-params')).toBeVisible()
}

test('运行参数：覆盖行带「本计划」，其余带「项目默认」', async ({ page }) => {
  await openLive(page)
  await expect(page.getByTestId('run-params-row-maxActiveTopics')).toContainText('2 个在途任务')
  await expect(page.getByTestId('run-params-source-maxActiveTopics')).toHaveText('本计划')
  await expect(page.getByTestId('run-params-source-watchdogTickSeconds')).toHaveText('项目默认')
  await expect(page.getByTestId('run-params-source-rotation.softTokens')).toHaveText('项目默认')
})

test('运行参数弹窗：非法值保存后行下报错且不关弹窗，改对后保存关闭并由投影事件更新', async ({ page }) => {
  await openLive(page)
  const before = Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))

  await page.getByTestId('run-params-edit').click()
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
  await expect(page.getByTestId('run-params-row-maxActiveTopics')).toContainText('3 个在途任务')
  const after = Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))
  expect(after).toBeGreaterThan(before)
})

test('运行参数弹窗：计划覆盖与项目默认不同的项标蓝点；取消和 Esc 放弃修改', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('run-params-edit').click()
  await expect(page.getByTestId('run-params-dot-maxActiveTopics')).toBeVisible()
  await expect(page.getByTestId('run-params-dot-lowRiskSelfMerge')).toHaveCount(0)
  await page.getByTestId('run-params-lowRiskSelfMerge').click()
  await expect(page.getByTestId('run-params-dot-lowRiskSelfMerge')).toBeVisible()
  await page.getByTestId('run-params-scope-project').click()
  await expect(page.getByTestId('run-params-dot-maxActiveTopics')).toHaveCount(0)
  await page.getByTestId('run-params-cancel').click()
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
  await page.getByTestId('run-params-edit').click()
  await expect(page.getByTestId('run-params-lowRiskSelfMerge')).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
})

test('运行参数弹窗：项目默认（P7），未被本计划覆盖的行跟着变，项目记忆留变更记录', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('run-params-edit').click()
  await page.getByTestId('run-params-scope-project').click()
  await page.getByTestId('run-params-watchdogTickSeconds').fill('120')
  await page.getByTestId('run-params-save').click()
  await expect(page.getByTestId('run-params-dialog')).toHaveCount(0)
  await expect(page.getByTestId('run-params-row-watchdogTickSeconds')).toContainText('120 秒')
  await expect(page.getByTestId('run-params-source-watchdogTickSeconds')).toHaveText('项目默认')
  await expect(page.getByTestId('run-params-source-maxActiveTopics')).toHaveText('本计划')
  await page.getByTestId('panel-tab-activity').click()
  await expect(page.locator('.cwl-act-row', { hasText: '运行参数 · 项目默认' }).first()).toContainText('项目默认运行参数已更新')
  await page.getByTestId('panel-tab-memory').click()
  await expect(page.getByTestId('project-memory-run-params-0')).toContainText('看门狗 tick')
  await expect(page.getByTestId('project-memory-run-params-0')).toContainText('项目默认')
})

test('运行参数弹窗（?runparams=1）：子代理模型被规则 r2 锁定，只读', async ({ page }) => {
  await page.goto('/?hb=0&demo=live&runparams=1')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('run-params-edit').click()
  await expect(page.getByTestId('run-params-lock')).toHaveText('规则 r2')
  await expect(page.getByTestId('run-params-subagentModel')).toBeDisabled()
  await expect(page.getByTestId('run-params-subagentModel')).toHaveValue('deepseek-flash')
  await expect(page.getByTestId('run-params-dot-models.topic')).toBeVisible()
  await expect(page.getByTestId('run-params-autonomy-auto-low')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('run-params-budgets.tokens')).toHaveValue('120')
  await expect(page.getByTestId('run-params-blackoutWindows')).toHaveValue('09:00–12:00')
})

test('项目记忆：按计划列出 policy 原文、创建时间与「提示词」来源', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('panel-tab-memory').click()
  await expect(page.getByTestId('project-memory')).toBeVisible()
  await expect(page.getByTestId('project-memory-plan-live')).toContainText('P2 演示：统一收件箱与实时推送')
  await expect(page.getByTestId('project-memory-policy-policy-1')).toContainText('不要改 docs/protocol.md')
  await expect(page.getByTestId('project-memory-source-policy-1')).toHaveText('提示词')
  await expect(page.getByTestId('project-memory-policy-policy-1')).toContainText('2026-12-05 09:16 UTC')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    for (const state of ['read', 'edit', 'memory'] as const) {
      test(`截图基线：${state} / ${theme} / ${size}`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await page.goto(`/?hb=0&demo=live&theme=${theme}`)
        await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
        if (state === 'read') {
          await expect(page.getByTestId('run-params')).toBeVisible()
        } else if (state === 'edit') {
          await page.goto(`/?hb=0&demo=live&runparams=1&theme=${theme}`)
          await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
          await page.getByTestId('run-params-edit').click()
          await expect(page.getByTestId('run-params-save')).toBeVisible()
        } else {
          await page.getByTestId('panel-tab-memory').click()
          await expect(page.getByTestId('project-memory')).toBeVisible()
        }
        await expect(page).toHaveScreenshot(`${SHOT_NAME[state]}-${theme}-${size}.png`, { fullPage: true })
      })
    }
  }
}
