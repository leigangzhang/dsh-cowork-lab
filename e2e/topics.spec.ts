/**
 * P1 主题标签页：一行一个主题，带当前任务号、状态与上下文用量。演示数据 ?demo=p1。
 * 截图基线：亮 / 暗 × 宽 / 窄；按平台分开存（linux 由 Claude 补）。
 */
import { expect, test } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

test('主题标签页一行一个主题，显示任务号与上下文用量', async ({ page }) => {
  await page.goto('/?hb=0&demo=p1')
  await page.getByTestId('panel-tab-topics').click()
  await expect(page.getByTestId('topic-list').locator('li')).toHaveCount(2)
  await expect(page.getByTestId('topic-row-topic-1')).toContainText('R2 第五波')
  await expect(page.getByTestId('topic-task-topic-1')).toHaveText('S3 阶段 3')
  await expect(page.getByTestId('topic-state-topic-1')).toHaveText('受阻')
  await expect(page.getByTestId('topic-state-topic-1')).toHaveAttribute('data-tone', 'danger')
  await expect(page.getByTestId('topic-context-topic-1')).toHaveText('412k')
})

test('空闲主题显示「空闲」', async ({ page }) => {
  await page.goto('/?hb=0&demo=p1')
  await page.getByTestId('panel-tab-topics').click()
  await expect(page.getByTestId('topic-task-topic-2')).toHaveText('空闲')
  await expect(page.getByTestId('topic-state-topic-2')).toHaveText('空闲')
  await expect(page.getByTestId('topic-state-topic-2')).toHaveAttribute('data-tone', 'neutral')
  await expect(page.getByTestId('topic-context-topic-2')).toHaveText('96k')
})

test('没有演示数据时主题标签页保持空状态', async ({ page }) => {
  await page.goto('/?hb=0')
  await page.getByTestId('panel-tab-topics').click()
  await expect(page.getByTestId('topic-list')).toHaveCount(0)
  await expect(page.getByTestId('panel-empty')).toContainText('还没有主题')
})

test('live 主题页按状态分组，点行打开对应主题会话', async ({ page }) => {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('panel-tab-topics').click()
  await expect(page.getByTestId('topic-list')).toBeVisible()
  await expect(page.getByTestId('topic-group-blocked')).toBeVisible()
  await expect(page.getByTestId('topic-group-done-toggle')).toBeVisible()
  const row = page.getByTestId('topic-group-blocked').locator('li').first()
  const title = await row.locator('.cwl-topic-tr-title').innerText()
  await row.click()
  await expect(page.getByTestId('main-chat')).toContainText(`主题会话「${title}」`)
  await page.getByTestId('main-chat-back').click()
  await expect(page.getByTestId('main-chat')).toContainText('主会话（宿主模拟）')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=p1&theme=${theme}`)
      await page.getByTestId('panel-tab-topics').click()
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await expect(page).toHaveScreenshot(`topics-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
