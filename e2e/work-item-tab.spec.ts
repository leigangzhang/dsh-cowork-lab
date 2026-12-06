/**
 * P4 右侧栏工作项标签与 Markdown 阅读态（T-0030）：?demo=live 的本地投影。
 * 行为：从计划列表打开 T4 的工作项 W1，标签与正文出现，计数来自投影；同一 id 不重复开；
 * 关闭后回到相邻的 Cowork 标签。
 * 截图基线：工作项标签 × 亮 / 暗 × 宽 / 窄（整页，与 shell.spec.ts 一致）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

/** 列表行的「打开文档」在悬停 / 聚焦时出现；先 hover 再点。 */
async function openFromPlanList(page: Page): Promise<void> {
  await page.getByTestId('plan-view-tab-list').click()
  await page.getByTestId('plan-list-task-T4').hover()
  await page.getByTestId('plan-open-work-item-T4').click()
}

async function openWorkItem(page: Page): Promise<void> {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  await openFromPlanList(page)
  await expect(page.getByTestId('work-item-tab')).toBeVisible()
}

test('工作项标签：从计划列表打开，正文、行号块与计数来自投影', async ({ page }) => {
  await openWorkItem(page)

  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toContainText('列表视图')
  await expect(page.getByTestId('work-item-crumb')).toContainText('· 工作项 · ')
  await expect(page.getByTestId('work-item-path')).toHaveText('docs/p2-board.md')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r1')
  await expect(page.getByTestId('work-item-thread-count')).toHaveText('批注 1')
  await expect(page.getByTestId('work-item-tab')).toHaveAttribute('data-suggestions', '2')

  const body = page.getByTestId('work-item-body')
  await expect(body.locator('[data-source-line-start]').first()).toBeVisible()
  // 块级元素的源码行范围是 1 起、闭区间：标题在第 1 行，代码块在第 15–18 行。
  await expect(body.locator('h1[data-source-line-start="1"][data-source-line-end="1"]')).toHaveText('列表视图设计方案')
  await expect(body.locator('pre[data-source-line-start="15"][data-source-line-end="18"]')).toContainText('store.snapshot()')
  await expect(body).toContainText('列表视图把 Feature 分组')
  await expect(body).toContainText('const projection = await store.snapshot()')
  await expect(body).toContainText('已释放的取最近一条')
})

test('工作项标签：同一工作项不重复开，关闭后回到 Cowork', async ({ page }) => {
  await openWorkItem(page)
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveCount(1)

  // 回到 Cowork 再点一次入口：id 已存在就切过去，不重复开。
  await page.getByTestId('sidebar-tab-cowork').click()
  await expect(page.getByTestId('plan-views')).toBeVisible()
  await openFromPlanList(page)
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveCount(1)

  await page.getByTestId('sidebar-tab-close-work-item:W1').click()
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveCount(0)
  await expect(page.getByTestId('sidebar-tab-cowork')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('cowork-panel')).toBeVisible()
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：工作项标签 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await expect(page.getByTestId('plan-views')).toBeVisible()
      await openFromPlanList(page)
      await expect(page.getByTestId('work-item-tab')).toBeVisible()
      await expect(page).toHaveScreenshot(`work-item-tab-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
