/**
 * P6 图表工作项（T-0039）：预览 / 分栏 / 源码、双向定位、错误态保留旧预览、元素批注；P7 转为画布。
 * 演示数据在 ?demo=live 的 T3：W2 图表工作项 + 一条会把源码改坏的文字建议。
 * 截图基线：预览 / 分栏 / 错误态 × 亮 / 暗 × 宽 / 窄（darwin；linux 由云端线程补）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

/** 从计划列表打开 T3 的图表工作项 W2。 */
async function openDiagram(page: Page): Promise<void> {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-list').click()
  await page.getByTestId('plan-list-task-T3').hover()
  await page.getByTestId('plan-open-work-item-T3').click()
  await expect(page.getByTestId('diagram-view')).toBeVisible()
  await expect(page.getByTestId('diagram-svg').locator('svg')).toBeVisible()
}

/** 接受种子建议，把 Mermaid 源码改坏：错误条出现，上一次的 SVG 仍保留。 */
async function breakSource(page: Page): Promise<void> {
  await page.getByTestId('diagram-mode-review').click()
  await page.getByTestId('suggestion-accept-SG-diagram-demo').click()
  await expect(page.getByTestId('suggestion-empty')).toBeVisible()
  await page.getByTestId('diagram-mode-preview').click()
  await expect(page.getByTestId('diagram-error')).toContainText('第 8 行第 10 列')
  await expect(page.getByTestId('diagram-preview')).toHaveAttribute('data-stale', 'true')
}

test('图表视图：预览 / 分栏 / 源码切换；分栏左源码右预览', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)

  // 宿主右侧栏约 490px，窄于 1200px：默认预览。
  await expect(page.getByTestId('diagram-view')).toHaveAttribute('data-mode', 'preview')
  await expect(page.getByTestId('diagram-preview-pane')).toBeVisible()
  await expect(page.getByTestId('diagram-source-pane')).toBeHidden()

  await page.getByTestId('diagram-mode-split').click()
  await expect(page.getByTestId('diagram-view')).toHaveAttribute('data-mode', 'split')
  await expect(page.getByTestId('diagram-source-pane')).toBeVisible()
  await expect(page.getByTestId('diagram-preview-pane')).toBeVisible()
  const sourceBox = await page.getByTestId('diagram-source-pane').boundingBox()
  const previewBox = await page.getByTestId('diagram-preview-pane').boundingBox()
  expect(sourceBox).not.toBeNull()
  expect(previewBox).not.toBeNull()
  expect(sourceBox!.x).toBeLessThan(previewBox!.x)

  await page.getByTestId('diagram-mode-source').click()
  await expect(page.getByTestId('diagram-source-pane')).toBeVisible()
  await expect(page.getByTestId('diagram-preview-pane')).toBeHidden()

  await page.getByTestId('diagram-mode-preview').click()
  await expect(page.getByTestId('diagram-preview-pane')).toBeVisible()
  await expect(page.getByTestId('diagram-source-pane')).toBeHidden()
})

test('双向定位：点 SVG 节点 → 源码滚到定义行并高亮全部 lines', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)
  await page.getByTestId('diagram-mode-split').click()

  await page.locator('[data-testid="diagram-svg"] [data-id="C"]').click()
  await expect(page.getByTestId('diagram-detail')).toContainText('C')
  await expect(page.getByTestId('diagram-detail')).toContainText('校验')
  await expect(page.getByTestId('diagram-detail')).toContainText('第 6、7、8 行')
  await expect(page.locator('[data-testid="diagram-svg"] [data-id="C"]')).toHaveAttribute('data-highlighted', 'true')

  const highlighted = page.locator('.cm-line.cwl-diagram-src-hl')
  await expect(highlighted).toHaveCount(3)
  await expect(highlighted.nth(0)).toContainText('B --> C{校验}')
  await expect(highlighted.nth(1)).toContainText('C -->|通过| D[追加事件]')
  await expect(highlighted.nth(2)).toContainText('C -->|拒绝| E[错误提示]')
})

test('双向定位：源码光标所在行 → 高亮 elementsAtLine 的元素', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)
  await page.getByTestId('diagram-mode-split').click()

  // 第 11 行：F -->|SSE| G[面板刷新]，包含 F、G 与连线 L_F_G。
  await page.getByTestId('diagram-source').locator('.cm-line').nth(10).click()
  await expect(page.locator('[data-testid="diagram-svg"] [data-id="F"]').first()).toHaveAttribute('data-highlighted', 'true')
  await expect(page.locator('[data-testid="diagram-svg"] [data-id="G"]').first()).toHaveAttribute('data-highlighted', 'true')
  await expect(
    page.locator('[data-testid="diagram-svg"] [data-id^="L_F_G_"]').first(),
  ).toHaveAttribute('data-highlighted', 'true')
})

test('错误态：错误条写行列出消息，旧预览保留并降透明度；点错误条跳到源码行', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)
  const svg = page.getByTestId('diagram-svg').locator('svg')
  await expect(svg).toBeVisible()

  await breakSource(page)
  await expect(page.getByTestId('diagram-error')).toContainText('第 8 行第 10 列')
  await expect(page.getByTestId('diagram-preview')).toHaveAttribute('data-stale', 'true')
  await expect(svg).toBeVisible()

  await page.getByTestId('diagram-error').click()
  await expect(page.getByTestId('diagram-view')).toHaveAttribute('data-mode', 'source')
  await expect(page.locator('.cm-line.cwl-diagram-src-hl')).toHaveCount(1)
  await expect(page.locator('.cm-line.cwl-diagram-src-hl')).toContainText('C -->|拒绝| E[错误提示]')
})

test('元素批注：选中节点批注后 SVG 上出现圆点，点开显示讨论串', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)

  await page.locator('[data-testid="diagram-svg"] [data-id="C"]').click()
  await page.getByTestId('diagram-annotate').click()
  await expect(page.getByTestId('diagram-compose')).toBeVisible()
  await page.getByTestId('diagram-annotation-input').fill('校验分支要再看一下')
  await page.getByTestId('diagram-annotation-save').click()

  const dot = page.getByTestId('diagram-dot-C')
  await expect(dot).toBeVisible()
  await expect(dot).toHaveText('1')
  await expect(page.getByTestId('work-item-thread-count')).toHaveText('批注 1')

  await dot.click()
  await expect(page.getByTestId('diagram-threads')).toBeVisible()
  await expect(page.getByTestId('diagram-threads')).toContainText('校验分支要再看一下')
})

test('转为画布：新开画布标签，场景有节点与箭头；源码出错时按钮禁用', async ({ page }) => {
  await openDiagram(page)
  await page.getByTestId('diagram-convert').click()
  const tab = page.getByTestId('sidebar-tab-work-item:W2-canvas')
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  await expect(tab).toContainText('实时推送流程（画布）')
  await expect(page.getByTestId('work-item-path')).toHaveText('docs/p6-runtime-flow.excalidraw')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r1')
  await expect(page.getByTestId('canvas-view')).toBeVisible()

  // 回到图表，把源码改坏后不能再转。
  await page.getByTestId('sidebar-tab-work-item:W2').click()
  await breakSource(page)
  await expect(page.getByTestId('diagram-convert')).toBeDisabled()
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：预览 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await page.getByTestId('plan-list-task-T3').hover()
      await page.getByTestId('plan-open-work-item-T3').click()
      await expect(page.getByTestId('diagram-svg').locator('svg')).toBeVisible()
      await expect(page.getByTestId('diagram-view')).toHaveAttribute('data-mode', 'preview')
      await expect(page).toHaveScreenshot(`diagram-preview-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：分栏 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await page.getByTestId('plan-list-task-T3').hover()
      await page.getByTestId('plan-open-work-item-T3').click()
      await expect(page.getByTestId('diagram-svg').locator('svg')).toBeVisible()
      await page.getByTestId('diagram-mode-split').click()
      await expect(page.getByTestId('diagram-source-pane')).toBeVisible()
      await expect(page).toHaveScreenshot(`diagram-split-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：错误态 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await page.getByTestId('plan-list-task-T3').hover()
      await page.getByTestId('plan-open-work-item-T3').click()
      await expect(page.getByTestId('diagram-svg').locator('svg')).toBeVisible()
      await breakSource(page)
      await expect(page).toHaveScreenshot(`diagram-error-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
