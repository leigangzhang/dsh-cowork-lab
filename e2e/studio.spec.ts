/**
 * P6 Artifact 工作室（T-0041）：Cowork 面板「工作项」标签里的卡片网格。
 * 数据在 ?demo=live：W1 文档、W2 图表、W3 画布、W4 无待处理建议的文档。
 * 截图基线：默认 / 筛选后 / 空状态 × 亮 / 暗 × 宽 / 窄（darwin）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openStudio(page: Page, extra = ''): Promise<void> {
  await page.goto(`/?hb=0&demo=live${extra}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('panel-tab-work-items').click()
  await expect(page.getByTestId('artifact-studio')).toBeVisible()
}

test('工作室：三种种类的卡片都在，按计划分组', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)

  for (const id of ['W1', 'W2', 'W3', 'W4']) {
    await expect(page.getByTestId(`studio-card-${id}`)).toBeVisible()
  }
  await expect(page.getByTestId('studio-card-W1')).toHaveAttribute('data-kind', 'markdown')
  await expect(page.getByTestId('studio-card-W2')).toHaveAttribute('data-kind', 'diagram')
  await expect(page.getByTestId('studio-card-W3')).toHaveAttribute('data-kind', 'canvas')
  await expect(page.getByTestId('studio-card-W1')).toContainText('1 条批注 · 2 条待处理建议')
  await expect(page.getByTestId('studio-card-W4')).toContainText('0 条批注 · 0 条待处理建议')
  await expect(page.getByTestId('studio-group-plan-live')).toContainText('P2 演示')
})

test('工作室：种类筛选与「只看有待处理的」', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  const cards = page.locator('[data-testid^="studio-card-"]')

  await page.getByTestId('studio-filter-diagram').click()
  await expect(cards).toHaveCount(1)
  await expect(page.getByTestId('studio-card-W2')).toBeVisible()

  await page.getByTestId('studio-filter-canvas').click()
  await expect(cards).toHaveCount(1)
  await expect(page.getByTestId('studio-card-W3')).toBeVisible()

  await page.getByTestId('studio-filter-all').click()
  await page.getByTestId('studio-filter-pending').click()
  await expect(cards).toHaveCount(3)
  await expect(page.getByTestId('studio-card-W4')).toHaveCount(0)
})

test('工作室：点卡片在右侧栏打开工作项标签', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await page.getByTestId('studio-card-W1').click()
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('annotated-document')).toBeVisible()
})

test('工作室：空状态', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page, '&studio=empty')
  await expect(page.getByTestId('studio-empty')).toBeVisible()
  await expect(page.getByTestId('studio-empty')).toContainText('还没有工作项')
  await expect(page.getByTestId('studio-card-W1')).toHaveCount(0)
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：默认 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('panel-tab-work-items').click()
      await expect(page.getByTestId('studio-card-W1')).toBeVisible()
      await expect(page.getByTestId('studio-card-W4')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-default-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：筛选后 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('panel-tab-work-items').click()
      await expect(page.getByTestId('studio-card-W1')).toBeVisible()
      await page.getByTestId('studio-filter-diagram').click()
      await expect(page.getByTestId('studio-card-W1')).toHaveCount(0)
      await expect(page.getByTestId('studio-card-W2')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-filtered-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：空状态 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}&studio=empty`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('panel-tab-work-items').click()
      await expect(page.getByTestId('studio-empty')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-empty-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
