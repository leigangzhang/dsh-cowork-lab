/**
 * P3 计划视图（T-0027）+ P7 列表补全（T-0051）：?demo=live 的本地投影。
 * 行为：观测条数字与投影一致；列表按 Feature 分组；筛选 chip、行展开（开工 / 完成 / token）、表头排序、组头折叠；
 * 切到 DAG 显示节点、切回列表。
 * 截图基线：默认 / 筛选（异常）/ 展开（T4）× 亮 / 暗 × 宽 / 窄（只截计划卡片，params-memory 另测整页）。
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

async function openLiveWithTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.goto(`/?hb=0&demo=live&theme=${theme}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-list').click()
  await expect(page.getByTestId('plan-list')).toBeVisible()
}

test('计划视图：观测条数字来自投影，列表按 Feature 分组，T4 显示完成与用时', async ({ page }) => {
  await openLive(page)

  await expect(page.getByTestId('observe-active')).toContainText('0')
  await expect(page.getByTestId('observe-waiting')).toContainText('1')
  await expect(page.getByTestId('observe-review')).toContainText('0')
  await expect(page.getByTestId('observe-attention')).toContainText('2')
  await expect(page.getByTestId('observe-done')).toContainText('1 / 4')
  await expect(page.getByTestId('observe-tokens')).toContainText('18.0k / 120.0k')
  await expect(page.getByTestId('observe-minutes')).toContainText('16 分')

  await expect(page.getByTestId('plan-list-group-F-inbox')).toContainText('统一收件箱')
  await expect(page.getByTestId('plan-list-group-F-inbox')).toContainText('0/2 完成')
  await expect(page.getByTestId('plan-list-group-F-board')).toContainText('1/1 完成')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('列表视图')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('已合并')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('5 分')
  await expect(page.getByTestId('plan-list-task-T4')).toContainText('30 分')
  // 原来的 token 列收进行展开。
  await page.getByTestId('plan-list-task-T4').click()
  await expect(page.getByTestId('plan-list-detail-T4')).toContainText('18.0k / 30.0k')
})

test('计划视图：切到 DAG 渲染节点，切回列表', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('plan-view-tab-dag').click()
  await expect(page.getByTestId('plan-view-dag')).toBeVisible()
  await expect(page.getByTestId('plan-dag')).toBeVisible()
  await expect(page.getByTestId('dag-node-T4')).toBeVisible()

  await page.getByTestId('plan-view-tab-list').click()
  await expect(page.getByTestId('plan-list')).toBeVisible()
  await expect(page.getByTestId('plan-list-task-T1')).toContainText('受阻 · 待审核')
})

test('列表：搜索框是 search 类型，输入后只留匹配任务', async ({ page }) => {
  await openLive(page)
  const search = page.getByTestId('plan-list-search')
  await expect(search).toHaveAttribute('type', 'search')
  await search.fill('截图基线')
  await expect(page.getByTestId('plan-list-task-T2')).toBeVisible()
  await expect(page.getByTestId('plan-list-task-T1')).toHaveCount(0)
  await search.fill('')
  await expect(page.getByTestId('plan-list-task-T1')).toBeVisible()
})

test('列表：筛选 chip 计数与筛选，组头计数跟着变', async ({ page }) => {
  await openLive(page)
  await expect(page.getByTestId('plan-list-count-all')).toHaveText('4')
  await expect(page.getByTestId('plan-list-count-active')).toHaveText('0')
  await expect(page.getByTestId('plan-list-count-review')).toHaveText('1')
  await expect(page.getByTestId('plan-list-count-attention')).toHaveText('1')
  await expect(page.getByTestId('plan-list-count-waiting')).toHaveText('1')
  await expect(page.getByTestId('plan-list-count-done')).toHaveText('1')

  await page.getByTestId('plan-list-filter-review').click()
  await expect(page.getByTestId('plan-list-task-T1')).toBeVisible()
  await expect(page.getByTestId('plan-list-task-T2')).toHaveCount(0)
  await expect(page.getByTestId('plan-list-task-T3')).toHaveCount(0)
  await expect(page.getByTestId('plan-list-group-F-inbox')).toContainText('0/1 完成')
  await expect(page.getByTestId('plan-list-group-F-board')).toHaveCount(0)

  await page.getByTestId('plan-list-filter-attention').click()
  await expect(page.getByTestId('plan-list-task-T3')).toBeVisible()
  await expect(page.getByTestId('plan-list-task-T1')).toHaveCount(0)
  await expect(page.getByTestId('plan-list-task-T2')).toHaveCount(0)
  await expect(page.getByTestId('plan-list-group-F-board')).toHaveCount(0)

  await page.getByTestId('plan-list-filter-done').click()
  await expect(page.getByTestId('plan-list-task-T4')).toBeVisible()
  await expect(page.getByTestId('plan-list-task-T1')).toHaveCount(0)
  await expect(page.getByTestId('plan-list-group-F-board')).toContainText('1/1 完成')

  await page.getByTestId('plan-list-filter-active').click()
  await expect(page.getByTestId('plan-list-filter-empty')).toHaveText('没有符合条件的任务。')
  await page.getByTestId('plan-list-filter-all').click()
  await expect(page.getByTestId('plan-list-task-T1')).toBeVisible()
})

test('列表：点行展开详情，同时只展开一行', async ({ page }) => {
  await openLive(page)
  await expect(page.getByTestId('plan-list-detail-T4')).toHaveCount(0)

  await page.getByTestId('plan-list-task-T4').click()
  const detail = page.getByTestId('plan-list-detail-T4')
  await expect(detail).toBeVisible()
  await expect(detail).toContainText('mem-session-5')
  await expect(detail).toContainText('17:05')
  await expect(detail).toContainText('活跃耗时')
  await expect(detail).toContainText('5 分')
  await expect(detail).toContainText('18.0k / 30.0k')
  await expect(detail).toContainText('1 次')
  await expect(page.getByTestId('plan-list-task-T4')).toHaveAttribute('data-expanded', 'true')

  await page.getByTestId('plan-list-task-T1').click()
  await expect(page.getByTestId('plan-list-detail-T4')).toHaveCount(0)
  await expect(page.getByTestId('plan-list-detail-T1')).toBeVisible()
  await page.getByTestId('plan-list-task-T1').click()
  await expect(page.getByTestId('plan-list-detail-T1')).toHaveCount(0)
})

test('列表：表头排序（任务号 / 状态 / 用时）与组头折叠', async ({ page }) => {
  await openLive(page)
  const inboxRows = page.getByTestId('plan-list-group-F-inbox').locator('[data-testid^="plan-list-task-"]')
  await expect(inboxRows.nth(0)).toContainText('T1')
  await expect(inboxRows.nth(1)).toContainText('T2')

  await page.getByTestId('plan-list-sort-taskId').click()
  await expect(page.getByTestId('plan-list-sort-taskId')).toHaveAttribute('data-sort', 'asc')
  await page.getByTestId('plan-list-sort-taskId').click()
  await expect(page.getByTestId('plan-list-sort-taskId')).toHaveAttribute('data-sort', 'desc')
  await expect(inboxRows.nth(0)).toContainText('T2')

  await page.getByTestId('plan-list-sort-status').click()
  await expect(page.getByTestId('plan-list-sort-status')).toHaveAttribute('data-sort', 'asc')
  await expect(inboxRows.nth(0)).toContainText('T2')
  await page.getByTestId('plan-list-sort-status').click()
  await expect(page.getByTestId('plan-list-sort-status')).toHaveAttribute('data-sort', 'desc')
  await expect(inboxRows.nth(0)).toContainText('T1')

  await page.getByTestId('plan-list-sort-active').click()
  await expect(page.getByTestId('plan-list-sort-active')).toHaveAttribute('data-sort', 'asc')
  await page.getByTestId('plan-list-sort-active').click()
  await expect(page.getByTestId('plan-list-sort-active')).toHaveAttribute('data-sort', 'desc')

  await page.getByTestId('plan-list-group-toggle-F-inbox').click()
  await expect(page.getByTestId('plan-list-task-T1')).toHaveCount(0)
  await expect(page.getByTestId('plan-list-group-F-inbox')).toContainText('0/2 完成')
  await page.getByTestId('plan-list-group-toggle-F-inbox').click()
  await expect(page.getByTestId('plan-list-task-T1')).toBeVisible()
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：列表默认 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openLiveWithTheme(page, theme)
      await expect(page.getByTestId('plan-list-filter-all')).toHaveAttribute('aria-pressed', 'true')
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-list-${theme}-${size}.png`)
    })

    test(`截图基线：列表筛选 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openLiveWithTheme(page, theme)
      await page.getByTestId('plan-list-filter-attention').click()
      await expect(page.getByTestId('plan-list-task-T3')).toBeVisible()
      await expect(page.getByTestId('plan-list-task-T1')).toHaveCount(0)
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-list-filtered-${theme}-${size}.png`)
    })

    test(`截图基线：列表展开 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openLiveWithTheme(page, theme)
      await page.getByTestId('plan-list-expand-T4').click()
      await expect(page.getByTestId('plan-list-detail-T4')).toBeVisible()
      // 展开后卡片变高，窄屏会超出面板可视区；先把卡片顶滚回面板顶部，截图从卡片头开始。
      await page.getByTestId('plan-views').evaluate((element) => element.scrollIntoView({ block: 'start' }))
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-list-expanded-${theme}-${size}.png`)
    })
  }
}
