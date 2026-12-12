/**
 * P0 前端壳：宿主模拟（右侧栏标签、sessionId、SSE）与空的 Cowork 面板路由。
 * 截图基线：亮 / 暗 × 宽 / 窄。
 */
import { expect, test } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

test('右侧栏注册了 Cowork 标签并默认打开', async ({ page }) => {
  await page.goto('/?hb=0')
  await expect(page.getByTestId('sidebar-tab-cowork')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('cowork-panel')).toBeVisible()
})

test('Cowork 面板五个标签，默认计划，点击切换并显示空状态', async ({ page }) => {
  await page.goto('/?hb=0')
  const tabs = page.getByRole('tablist', { name: 'Cowork 视图' }).getByRole('tab')
  await expect(tabs).toHaveText(['计划', '主题', '工作项', '项目记忆', '活动'])
  await expect(page.getByTestId('panel-tab-plan')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('panel-empty')).toContainText('还没有计划')
  await page.getByTestId('panel-tab-activity').click()
  await expect(page.getByTestId('panel-tab-activity')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('panel-body-activity')).toBeVisible()
  await expect(page.getByTestId('panel-empty')).toContainText('还没有活动')
})

test('左侧主区：Chat 默认，切到 Cowork 显示空工作室', async ({ page }) => {
  await page.goto('/?hb=0')
  await expect(page.getByTestId('main-tab-chat')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('main-chat')).toContainText('主会话（宿主模拟）')
  await page.getByTestId('main-tab-cowork').click()
  await expect(page.getByTestId('main-tab-cowork')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('artifact-studio')).toBeVisible()
  await expect(page.getByTestId('studio-empty')).toContainText('工作室里还没有条目')
})

test('左侧主区：?main=cowork 直接打开 Cowork', async ({ page }) => {
  await page.goto('/?hb=0&main=cowork')
  await expect(page.getByTestId('main-tab-cowork')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('artifact-studio')).toBeVisible()
})

test('sessionId 从宿主传入面板', async ({ page }) => {
  await page.goto('/?hb=0&session=abc-123')
  await expect(page.getByTestId('host-session')).toContainText('abc-123')
  await expect(page.getByTestId('stream-status')).toContainText('会话 abc-123')
})

test('模拟 SSE：先 hello 再心跳', async ({ page }) => {
  await page.goto('/?hb=100')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('stream-status')).toContainText('协议 1.10.0')
  await expect
    .poll(async () => Number(await page.getByTestId('stream-heartbeats').getAttribute('data-count')))
    .toBeGreaterThanOrEqual(2)
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await expect(page).toHaveScreenshot(`shell-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
