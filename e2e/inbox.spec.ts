/**
 * P1 收件箱：一行一项、原位展开一项、选操作后移除。演示数据 ?demo=p1。
 * 截图基线：收起 / 展开 × 亮 / 暗 × 宽 / 窄。
 */
import { expect, test } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

test('收件箱一行一项，按顺序显示类型、标题、任务号', async ({ page }) => {
  await page.goto('/?hb=0&demo=p1')
  const rows = page.getByTestId('inbox').getByRole('button', { expanded: false })
  await expect(rows).toHaveCount(3)
  await expect(page.getByTestId('inbox-row-I1')).toContainText('受阻')
  await expect(page.getByTestId('inbox-row-I1')).toContainText('S3')
  await expect(page.getByTestId('inbox-row-I3')).toContainText('待批准')
})

test('同时只展开一项，再点收起，Esc 收起', async ({ page }) => {
  await page.goto('/?hb=0&demo=p1')
  await page.getByTestId('inbox-row-I1').click()
  await expect(page.getByTestId('inbox-row-I1')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('inbox-body-I1')).toContainText('72 分钟')
  await page.getByTestId('inbox-row-I2').click()
  await expect(page.getByTestId('inbox-body-I1')).toHaveCount(0)
  await expect(page.getByTestId('inbox-body-I2')).toContainText('越界改动：docs/plan.md')
  await page.getByTestId('inbox-row-I2').click()
  await expect(page.getByTestId('inbox-body-I2')).toHaveCount(0)
  await page.getByTestId('inbox-row-I3').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('inbox-body-I3')).toHaveCount(0)
})

test('展开项只有一个主操作；选操作后移除并计数', async ({ page }) => {
  await page.goto('/?hb=0&demo=p1')
  await page.getByTestId('inbox-row-I2').click()
  await expect(page.getByTestId('inbox-body-I2').locator('[data-variant="primary"]')).toHaveCount(1)
  await page.getByTestId('inbox-action-I2-accept').click()
  await expect(page.getByTestId('inbox-item-I2')).toHaveCount(0)
  await expect(page.getByTestId('inbox-resolved')).toHaveText('已处理 1 项')
})

test('没有演示数据时不显示收件箱', async ({ page }) => {
  await page.goto('/?hb=0')
  await expect(page.getByTestId('inbox')).toHaveCount(0)
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    for (const state of ['collapsed', 'expanded'] as const) {
      test(`截图基线：${state} / ${theme} / ${size}`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await page.goto(`/?hb=0&demo=p1&theme=${theme}`)
        await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
        if (state === 'expanded') await page.getByTestId('inbox-row-I1').click()
        await expect(page).toHaveScreenshot(`inbox-${state}-${theme}-${size}.png`, { fullPage: true })
      })
    }
  }
}
