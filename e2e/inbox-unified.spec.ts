/**
 * P2 统一收件箱（Claude 写）：主题上报、看门狗告警、计划批准同一列表，按优先级 → 时间排序。演示数据 ?demo=p2。
 * 截图基线：收起 / 展开（受阻，带留言框）× 亮 / 暗 × 宽 / 窄。
 */
import { expect, test } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

test('统一收件箱按优先级再按时间排序', async ({ page }) => {
  await page.goto('/?hb=0&demo=p2')
  const ids = await page.getByTestId('inbox').locator('li').evaluateAll((items) => items.map((li) => li.getAttribute('data-testid')))
  expect(ids).toEqual(['inbox-item-W1', 'inbox-item-B1', 'inbox-item-W2', 'inbox-item-R1', 'inbox-item-N1'])
  await expect(page.getByTestId('inbox-row-W1')).toContainText('告警')
  await expect(page.getByTestId('inbox-row-N1')).toContainText('待批准')
})

test('看门狗告警展开后显示会话，打开会话后移除', async ({ page }) => {
  await page.goto('/?hb=0&demo=p2')
  await page.getByTestId('inbox-row-W1').click()
  await expect(page.getByTestId('inbox-session-W1')).toHaveText('会话 mem-session-1')
  await expect(page.getByTestId('inbox-note-W1')).toHaveCount(0)
  await page.getByTestId('inbox-action-W1-open_session').click()
  await expect(page.getByTestId('inbox-item-W1')).toHaveCount(0)
  await expect(page.getByTestId('inbox-resolved')).toHaveText('已处理 1 项')
})

test('回复必须写留言；退回修改可以不写', async ({ page }) => {
  await page.goto('/?hb=0&demo=p2')
  await page.getByTestId('inbox-row-B1').click()
  await expect(page.getByTestId('inbox-action-B1-answer')).toBeDisabled()
  await page.getByTestId('inbox-note-B1').fill('按消息时间')
  await expect(page.getByTestId('inbox-action-B1-answer')).toBeEnabled()
  await page.getByTestId('inbox-action-B1-answer').click()
  await expect(page.getByTestId('inbox-item-B1')).toHaveCount(0)
  await page.getByTestId('inbox-row-R1').click()
  await expect(page.getByTestId('inbox-action-R1-revise')).toBeEnabled()
})

test('切换展开项时清空留言', async ({ page }) => {
  await page.goto('/?hb=0&demo=p2')
  await page.getByTestId('inbox-row-B1').click()
  await page.getByTestId('inbox-note-B1').fill('草稿')
  await page.getByTestId('inbox-row-R1').click()
  await expect(page.getByTestId('inbox-note-R1')).toHaveValue('')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    for (const state of ['collapsed', 'expanded'] as const) {
      test(`截图基线：unified ${state} / ${theme} / ${size}`, async ({ page }) => {
        await page.setViewportSize(viewport)
        await page.goto(`/?hb=0&demo=p2&theme=${theme}`)
        await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
        if (state === 'expanded') await page.getByTestId('inbox-row-B1').click()
        await expect(page).toHaveScreenshot(`inbox-unified-${state}-${theme}-${size}.png`, { fullPage: true })
      })
    }
  }
}
