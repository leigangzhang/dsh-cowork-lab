/**
 * P3 DAG 视图（Claude）：?demo=live 的本地投影。计划卡片默认显示 DAG。
 * 行为：四个任务节点，T1 → T2 有边；选中 T4 显示详情条（完成、token），选中 T1 时与它相连的 T2 不变淡、T3 变淡；关闭。
 * 截图基线：未选中 / 选中 T1 × 亮 / 暗 × 宽 / 窄（只截计划卡片）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openLive(page: Page, theme = 'light'): Promise<void> {
  await page.goto(`/?hb=0&demo=live&theme=${theme}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('plan-view-dag')).toBeVisible()
  await expect(page.getByTestId('dag-node-T4')).toBeVisible()
}

test('DAG：默认视图，四个节点，T1 → T2 的边', async ({ page }) => {
  await openLive(page)
  await expect(page.getByTestId('plan-view-tab-dag')).toHaveAttribute('aria-selected', 'true')
  for (const id of ['T1', 'T2', 'T3', 'T4']) await expect(page.getByTestId(`dag-node-${id}`)).toBeVisible()
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
  await expect(page.getByTestId('dag-node-T1')).toHaveAttribute('data-status', 'blocked')
  await expect(page.getByTestId('dag-detail-empty')).toBeVisible()
})

test('DAG：选中节点显示单任务观测，相连节点高亮，关闭', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('dag-node-T4').click()
  const detail = page.getByTestId('dag-detail')
  await expect(detail).toContainText('T4')
  await expect(detail).toContainText('已合并')
  await expect(detail).toContainText('18.0k / 30.0k')
  await expect(detail).toContainText('5 分')

  await page.getByTestId('dag-node-T1').click()
  await expect(detail).toContainText('受阻 · 待审核')
  await expect(page.getByTestId('dag-node-T2')).not.toHaveAttribute('data-dim', 'true')
  await expect(page.getByTestId('dag-node-T3')).toHaveAttribute('data-dim', 'true')

  await page.getByTestId('dag-detail-close').click()
  await expect(page.getByTestId('dag-detail-empty')).toBeVisible()
  await expect(page.getByTestId('dag-node-T3')).not.toHaveAttribute('data-dim', 'true')
})

test('DAG：有工作项的任务在详情条里打开文档（P4）', async ({ page }) => {
  await openLive(page)
  await page.getByTestId('dag-node-T1').click()
  await expect(page.getByTestId('dag-open-work-item')).toHaveCount(0)
  await page.getByTestId('dag-node-T4').click()
  await page.getByTestId('dag-open-work-item').click()
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('annotated-document')).toBeVisible()
})

test('DAG：关键路径高亮、缩放控制与图例（P7）', async ({ page }) => {
  await openLive(page)
  await expect(page.getByTestId('plan-critical-path')).toContainText('关键路径')
  await expect(page.getByTestId('dag-legend')).toBeVisible()
  await expect(page.getByTestId('dag-critical-toggle')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('dag-critical-toggle').click()
  await expect(page.getByTestId('dag-critical-toggle')).toHaveAttribute('aria-pressed', 'false')
  await page.getByTestId('dag-critical-toggle').click()
  await expect(page.getByTestId('dag-critical-toggle')).toHaveAttribute('aria-pressed', 'true')
  const beforePct = await page.getByTestId('dag-zoom-pct').textContent()
  await page.getByTestId('dag-zoom-in').click()
  await expect(page.getByTestId('dag-zoom-pct')).not.toHaveText(beforePct ?? '')
  await page.getByTestId('dag-zoom-fit').click()
  await expect(page.getByTestId('dag-zoom-pct')).toHaveText(beforePct ?? '')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：DAG / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openLive(page, theme)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-dag-${theme}-${size}.png`)
    })
    test(`截图基线：DAG 选中 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openLive(page, theme)
      await page.getByTestId('dag-node-T1').click()
      await expect(page.getByTestId('dag-detail')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-dag-selected-${theme}-${size}.png`)
    })
  }
}

test('运行总览：右侧栏拉宽后 DAG 跟着变宽，点任务看到详情', async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 900 })
  await page.goto('/?hb=0&demo=design&main=cowork&scene=main-overview')
  const canvas = page.getByTestId('dag-canvas')
  await expect(canvas).toBeVisible()
  const before = (await canvas.boundingBox())!.width
  const handle = (await page.getByTestId('host-sidebar-resizer').boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, 450)
  await page.mouse.down()
  await page.mouse.move(handle.x - 500, 450, { steps: 10 })
  await page.mouse.up()
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(before + 100)
  await expect(page.getByTestId('dag-detail')).toHaveCount(0)
  await page.getByTestId('dag-node-T4').click()
  await expect(page.getByTestId('dag-detail')).toBeVisible()
})
