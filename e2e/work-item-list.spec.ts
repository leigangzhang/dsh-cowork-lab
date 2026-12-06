/**
 * P6 补充：右侧 Cowork 面板「工作项」列表（T-0045）。
 * 数据在 ?demo=live：W1 文档（T4，待确认）、W2 图表（T3，待确认）、W3 画布（T2，待确认）、W4 手动文档（进行中）。
 * 截图基线：默认 / 筛选后 / 已完成展开 × 亮 / 暗 × 宽 / 窄。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openList(page: Page, theme: 'light' | 'dark' = 'light'): Promise<void> {
  await page.goto(`/?hb=0&demo=live&theme=${theme}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  await page.getByTestId('panel-tab-work-items').click()
  await expect(page.getByTestId('work-item-list')).toHaveAttribute('data-loaded', 'true')
}

/** 在标签里确认 W4，再回到 Cowork 列表。 */
async function confirmW4(page: Page): Promise<void> {
  await page.getByTestId('work-item-row-W4').click()
  await expect(page.getByTestId('work-item-tab')).toBeVisible()
  await page.getByTestId('work-item-confirm').click()
  await expect(page.getByTestId('work-item-confirm')).toHaveText('已确认')
  await expect(page.getByTestId('work-item-confirm')).toBeDisabled()
  await page.getByTestId('sidebar-tab-close-work-item:W4').click()
  await expect(page.getByTestId('work-item-list')).toBeVisible()
}

test('工作项列表：按阶段分组、计数与副标题', async ({ page }) => {
  await openList(page)
  await expect(page.getByTestId('work-item-filter-all')).toContainText('4')
  await expect(page.getByTestId('work-item-filter-confirm')).toContainText('3')
  await expect(page.getByTestId('work-item-filter-feedback')).toContainText('0')
  await expect(page.getByTestId('work-item-filter-active')).toContainText('1')

  const confirm = page.getByTestId('work-item-group-confirm')
  await expect(confirm.locator('.cwl-wil-group-head')).toContainText('3')
  await expect(confirm.getByTestId('work-item-row-W1')).toBeVisible()
  await expect(page.getByTestId('work-item-row-sub-W1')).toHaveText('列表视图 · T4 · 批注 1')
  await expect(page.getByTestId('work-item-row-sub-W2')).toHaveText('实时推送 · T3')
  await expect(page.getByTestId('work-item-row-sub-W4')).toHaveText('手动打开')
  await expect(page.getByTestId('work-item-group-active').getByTestId('work-item-row-W4')).toBeVisible()
  await expect(page.getByTestId('work-item-group-done')).toHaveCount(0)
  // Cowork 标签的徽标 = 待确认 + 需反馈。
  await expect(page.getByTestId('sidebar-tab-badge-cowork')).toHaveText('3')
})

test('工作项列表：阶段筛选与按标题搜索', async ({ page }) => {
  await openList(page)
  await page.getByTestId('work-item-filter-active').click()
  await expect(page.getByTestId('work-item-group-confirm')).toHaveCount(0)
  await expect(page.getByTestId('work-item-row-W4')).toBeVisible()

  await page.getByTestId('work-item-filter-all').click()
  await page.getByTestId('work-item-search-toggle').click()
  await page.getByTestId('work-item-search').fill('收件箱')
  await expect(page.getByTestId('work-item-row-W3')).toBeVisible()
  await expect(page.getByTestId('work-item-row-W4')).toBeVisible()
  await expect(page.getByTestId('work-item-row-W1')).toHaveCount(0)
  await page.getByTestId('work-item-search').fill('不存在的标题')
  await expect(page.getByTestId('work-item-none')).toBeVisible()
  // 收起搜索时清空过滤。
  await page.getByTestId('work-item-search-toggle').click()
  await expect(page.getByTestId('work-item-row-W1')).toBeVisible()
})

test('工作项列表：点行在右侧栏开标签，同一 id 不重开，标签带种类图标', async ({ page }) => {
  await openList(page)
  await page.getByTestId('work-item-row-W2').click()
  await expect(page.getByTestId('sidebar-tab-work-item:W2')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('sidebar-tab-work-item:W2').locator('.cwl-wil-kind')).toHaveText('图')
  await page.getByTestId('sidebar-tab-cowork').click()
  await expect(page.getByTestId('work-item-row-W2')).toHaveAttribute('data-open', 'true')
  await page.getByTestId('work-item-row-W2').click()
  await expect(page.getByTestId('sidebar-tab-work-item:W2')).toHaveCount(1)
})

test('工作项标签：确认后显示已确认，行移到已完成，展开可见', async ({ page }) => {
  await openList(page)
  await confirmW4(page)
  await expect(page.getByTestId('work-item-group-active')).toHaveCount(0)
  const toggle = page.getByTestId('work-item-done-toggle')
  await expect(toggle).toContainText('已完成 1 个工作项 · 收件箱验收记录')
  await expect(page.getByTestId('work-item-row-W4')).toHaveCount(0)
  await toggle.click()
  await expect(page.getByTestId('work-item-row-W4')).toHaveAttribute('data-stage', 'done')
})

test('工作项标签：标签头面包屑、模式分段、批注开关与源码视图', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openList(page)
  await page.getByTestId('work-item-row-W1').click()
  await expect(page.getByTestId('work-item-crumb')).toHaveText('docs/p2-board.md · 工作项 · 列表视图 T4')
  await expect(page.getByTestId('work-item-mode-review')).toHaveCount(0)
  await expect(page.getByTestId('suggestion-summary')).toContainText('建议 2 处')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r1')

  await page.getByTestId('work-item-thread-count').click()
  await expect(page.getByTestId('work-item-tab')).toHaveAttribute('data-threads', 'hidden')
  await expect(page.getByTestId('annotation-gutter')).toBeHidden()
  await page.getByTestId('work-item-thread-count').click()
  await expect(page.getByTestId('annotation-gutter')).toBeVisible()

  await page.getByTestId('work-item-mode-source').click()
  await expect(page.getByTestId('work-item-source').locator('li').first()).toContainText('# 列表视图设计方案')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：默认 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openList(page, theme)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`work-item-list-default-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：筛选后 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openList(page, theme)
      await page.getByTestId('work-item-filter-active').click()
      await expect(page.getByTestId('work-item-group-confirm')).toHaveCount(0)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`work-item-list-filtered-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：已完成展开 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openList(page, theme)
      await confirmW4(page)
      await page.getByTestId('work-item-done-toggle').click()
      await expect(page.getByTestId('work-item-row-W4')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`work-item-list-done-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
