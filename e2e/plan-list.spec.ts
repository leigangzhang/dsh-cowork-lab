/**
 * P3 计划视图（T-0027）：?demo=live 的本地投影。
 * 行为：观测条数字与投影一致；列表按 Feature 分组，T4 显示完成与 token；切到 DAG 显示节点、切回列表。
 * 截图基线：观测条 + 列表 × 亮 / 暗 × 宽 / 窄（只截计划卡片，params-memory 另测整页）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openLive(page: Page): Promise<void> {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  // P3 收尾起默认视图是 DAG，列表要先切过去。
  await page.getByTestId('plan-view-tab-list').click()
}

test('计划视图：观测条数字来自投影，列表按 Feature 分组，T4 显示完成与 token', async ({ page }) => {
  await openLive(page)

  await expect(page.getByTestId('observe-active')).toContainText('0')
  await expect(page.getByTestId('observe-waiting')).toContainText('1')
  await expect(page.getByTestId('observe-review')).toContainText('0')
  await expect(page.getByTestId('observe-attention')).toContainText('2')
  await expect(page.getByTestId('observe-done')).toContainText('1 / 4')
  await expect(page.getByTestId('observe-tokens')).toContainText('18.0k / 120.0k')
  await expect(page.getByTestId('observe-minutes')).toContainText('16 分')

  await expect(page.getByTestId('plan-list-group-F-inbox')).toContainText('统一收件箱')
  await expect(page.getByTestId('plan-list-group-F-inbox')).toContainText('完成 0 / 2')
  await expect(page.getByTestId('plan-list-group-F-board')).toContainText('完成 1 / 1')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('列表视图')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('完成')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('18.0k')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('5 分')
})

test('计划视图：切到 DAG 渲染节点，切回列表', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('plan-view-tab-dag').click()
  await expect(page.getByTestId('plan-view-dag')).toBeVisible()
  await expect(page.getByTestId('plan-dag')).toBeVisible()
  await expect(page.getByTestId('dag-node-T4')).toBeVisible()

  await page.getByTestId('plan-view-tab-list').click()
  await expect(page.getByTestId('plan-list')).toBeVisible()
  await expect(page.getByTestId('plan-list-task-T1')).toContainText('受阻')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：列表 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await expect(page.getByTestId('plan-list')).toBeVisible()
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-list-${theme}-${size}.png`)
    })
  }
}
