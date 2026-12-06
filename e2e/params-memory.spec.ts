/**
 * P2 运行参数与项目记忆（T-0023）：?demo=live 的本地投影。
 * 行为：覆盖行标记、非法值保存后字段报错且不关表单、合法值保存后回到只读并由投影事件更新；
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

test('运行参数：并发为 0 保存后字段报错且不关表单，改成 2 保存后由投影事件回到只读', async ({ page }) => {
  await openLive(page)
  const before = Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))

  await page.getByTestId('run-params-edit').click()
  await page.getByTestId('run-params-maxActiveTopics').fill('0')
  await page.getByTestId('run-params-save').click()
  await expect(page.getByTestId('run-params-error-maxActiveTopics')).toHaveText('并发超出允许范围')
  await expect(page.getByTestId('run-params-save')).toBeVisible()
  // 被拒的保存不写事件，本地投影的 seq 不变。
  expect(Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))).toBe(before)

  await page.getByTestId('run-params-maxActiveTopics').fill('2')
  await page.getByTestId('run-params-save').click()
  await expect(page.getByTestId('run-params-edit')).toBeVisible()
  await expect(page.getByTestId('run-params-row-maxActiveTopics')).toContainText('2 个在途任务')
  // 保存成功走 setRunParams → plan.run_params_changed → 本地投影，seq 前进。
  const after = Number(await page.getByTestId('cowork-panel').getAttribute('data-projection-seq'))
  expect(after).toBeGreaterThan(before)
})

test('运行参数：存为项目默认（P7），未被本计划覆盖的行跟着变', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('run-params-edit').click()
  await page.getByTestId('run-params-watchdogTickSeconds').fill('120')
  await page.getByTestId('run-params-save-defaults').click()
  await expect(page.getByTestId('run-params-edit')).toBeVisible()
  await expect(page.getByTestId('run-params-row-watchdogTickSeconds')).toContainText('120 秒')
  await expect(page.getByTestId('run-params-source-watchdogTickSeconds')).toHaveText('项目默认')
  await expect(page.getByTestId('run-params-source-maxActiveTopics')).toHaveText('本计划')
  await page.getByTestId('panel-tab-activity').click()
  await expect(page.locator('.cwl-act-row', { hasText: '运行参数 · 项目默认' }).first()).toContainText('项目默认运行参数已更新')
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
