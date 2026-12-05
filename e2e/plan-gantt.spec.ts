/**
 * P3 甘特视图（T-0028）：?demo=live 的本地投影 + ganttLayout。
 * 行为：T4 是 done 条、T1/T3 是 active 条、T2 是 estimated 条且开始不早于 T1 的预计结束；现在线存在。
 * 截图基线：计划卡片（观测条 + 甘特）× 亮 / 暗 × 宽 / 窄。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openGantt(page: Page): Promise<void> {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-gantt').click()
  await expect(page.getByTestId('plan-gantt')).toBeVisible()
}

test('甘特：完成 / 进行中 / 估位条的 kind 正确，估位接在前驱预计结束之后，现在线存在', async ({ page }) => {
  await openGantt(page)

  await expect(page.getByTestId('gantt-bar-T4')).toHaveAttribute('data-kind', 'done')
  await expect(page.getByTestId('gantt-bar-T1')).toHaveAttribute('data-kind', 'active')
  await expect(page.getByTestId('gantt-bar-T3')).toHaveAttribute('data-kind', 'active')
  await expect(page.getByTestId('gantt-bar-T2')).toHaveAttribute('data-kind', 'estimated')

  const t1ExpectedEnd = await page.getByTestId('gantt-bar-T1').getAttribute('data-expected-end')
  const t2Start = await page.getByTestId('gantt-bar-T2').getAttribute('data-start')
  expect(t1ExpectedEnd).not.toBeNull()
  expect(t2Start).not.toBeNull()
  expect(Date.parse(t2Start as string)).toBeGreaterThanOrEqual(Date.parse(t1ExpectedEnd as string))

  await expect(page.getByTestId('gantt-now')).toBeVisible()
  await expect(page.getByTestId('gantt-axis')).toContainText('17:00')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：甘特 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-gantt').click()
      await expect(page.getByTestId('plan-gantt')).toBeVisible()
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-gantt-${theme}-${size}.png`)
    })
  }
}
