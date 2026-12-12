/**
 * P5 DAG 补丁预览（Claude）：?demo=live&patch=1 在种子之后提交一份需要批准的补丁（T-0034）：
 * 拆 T2 为 T2a → T2b，并新增 T5（依赖 T2b）。
 * 行为：补丁条显示原因与计数；新增、取消节点有标记；隐藏预览回到原图；批准后补丁条消失、T2 取消、新任务进计划；驳回后原图不变。
 * 截图基线：预览打开 × 亮 / 暗 × 宽 / 窄（只截计划卡片）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openPatched(page: Page, theme = 'light'): Promise<void> {
  await page.goto(`/?hb=0&demo=live&patch=1&theme=${theme}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('dag-patch-preview-toggle').click()
  await expect(page.getByTestId('dag-patch')).toBeVisible()
}

test('补丁预览：补丁条、节点标记、边的增删', async ({ page }) => {
  await openPatched(page)
  const bar = page.getByTestId('dag-patch')
  await expect(bar).toContainText('收件箱截图基线拆成两步')
  await expect(page.getByTestId('dag-patch-counts')).toHaveText('新增 3 · 修改 0 · 取消 1')
  await expect(page.getByTestId('dag-node-T2')).toHaveAttribute('data-diff', 'removed')
  for (const id of ['T2a', 'T2b', 'T5']) {
    await expect(page.getByTestId(`dag-node-${id}`)).toHaveAttribute('data-diff', 'added')
  }
  await expect(page.locator('.react-flow__edge.cwl-dag-edge-added')).toHaveCount(3)
  await expect(page.locator('.react-flow__edge.cwl-dag-edge-removed')).toHaveCount(1)

  await page.getByTestId('dag-node-T2a').click()
  await expect(page.getByTestId('dag-detail')).toContainText('补丁新增')
})

test('补丁预览：隐藏预览回到原图', async ({ page }) => {
  await openPatched(page)
  await page.getByTestId('dag-patch-toggle').click()
  await expect(page.getByTestId('dag-node-T2a')).toHaveCount(0)
  await expect(page.getByTestId('dag-node-T2')).not.toHaveAttribute('data-diff', /.+/)
  await page.getByTestId('dag-patch-preview-toggle').click()
  await expect(page.getByTestId('dag-node-T2a')).toBeVisible()
})

test('补丁预览：批准后应用补丁', async ({ page }) => {
  await openPatched(page)
  await page.getByTestId('dag-patch-apply').click()
  await expect(page.getByTestId('dag-patch')).toHaveCount(0)
  await expect(page.getByTestId('dag-node-T2')).toHaveAttribute('data-status', 'cancelled')
  for (const id of ['T2a', 'T2b', 'T5']) {
    await expect(page.getByTestId(`dag-node-${id}`)).toHaveAttribute('data-status', 'pending')
    await expect(page.getByTestId(`dag-node-${id}`)).not.toHaveAttribute('data-diff', /.+/)
  }
})

test('补丁预览：驳回后原图不变', async ({ page }) => {
  await openPatched(page)
  await page.getByTestId('dag-patch-reject').click()
  await expect(page.getByTestId('dag-patch')).toHaveCount(0)
  await expect(page.getByTestId('dag-node-T2a')).toHaveCount(0)
  await expect(page.getByTestId('dag-node-T2')).toHaveAttribute('data-status', 'pending')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：DAG 补丁预览 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openPatched(page, theme)
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-patch-${theme}-${size}.png`)
    })
  }
}
