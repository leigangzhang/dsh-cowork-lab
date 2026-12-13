/**
 * P6 图表工作项（T-0039）：预览 / 分栏 / 源码、双向定位、错误态保留旧预览、元素批注；P7 转为画布。
 * P7（T-0050）：源码可编辑（Mermaid 高亮、防抖预览、保存 / 放弃、版本落后不覆盖、待处理建议提示）。
 * 演示数据在 ?demo=live 的 T3：W2 图表工作项 + 一条会把源码改坏的文字建议。
 * 截图基线：预览 / 分栏 / 错误态 / 源码编辑中 × 亮 / 暗 × 宽 / 窄（darwin；linux 由云端线程补）。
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
  await page.getByTestId('suggestion-accept-SG-diagram-demo').click()
  await expect(page.getByTestId('suggestion-accept-SG-diagram-demo')).toHaveCount(0)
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
  // 右栏含 1 条元素批注 + 1 条待处理建议（共 2 项）。
  await expect(page.getByTestId('work-item-thread-count')).toHaveText('批注 2')

  await dot.click()
  await expect(page.getByTestId('diagram-threads')).toBeVisible()
  await expect(page.getByTestId('diagram-threads')).toContainText('校验分支要再看一下')

  // 缩放后圆点仍贴在节点右上角。
  const node = page.locator('[data-testid="diagram-svg"] [data-id="C"]').first()
  const offset = async (): Promise<number> => {
    const [d, n] = [await dot.boundingBox(), await node.boundingBox()]
    if (d === null || n === null) return Number.POSITIVE_INFINITY
    return Math.hypot(d.x + d.width / 2 - (n.x + n.width), d.y + d.height / 2 - n.y)
  }
  await page.getByRole('button', { name: '放大' }).click()
  await page.getByRole('button', { name: '放大' }).click()
  await expect.poll(offset).toBeLessThan(4)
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

test('源码编辑：改源码后预览防抖更新，保存后版本 +1', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)
  await page.getByTestId('diagram-mode-split').click()
  await expect(page.getByTestId('diagram-source-title')).toHaveText('源码 · Mermaid')

  const source = page.getByTestId('diagram-source-input')
  await source.click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText('flowchart TD\n  A[开始] --> B[完成]')
  await expect(page.getByTestId('diagram-source-status')).toHaveText('未保存')
  await expect(page.getByTestId('diagram-source-save')).toBeEnabled()
  // 防抖 300ms 后预览换成新文本。
  await expect(page.getByTestId('diagram-svg')).toContainText('开始')
  await expect(page.getByTestId('diagram-svg')).toContainText('完成')

  await page.getByTestId('diagram-source-save').click()
  await expect(page.getByTestId('diagram-source-status')).toHaveText('已保存 · r2')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r2')
})

test('源码编辑：语法错误保留旧图，放弃恢复原文', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)
  await page.getByTestId('diagram-mode-split').click()

  const source = page.getByTestId('diagram-source-input')
  await source.click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText('flowchart TD\n  A --> ')
  await expect(page.getByTestId('diagram-error')).toContainText('第 2 行')
  await expect(page.getByTestId('diagram-preview')).toHaveAttribute('data-stale', 'true')
  // 旧图还在（错误不清空预览）。
  await expect(page.getByTestId('diagram-svg').locator('svg')).toBeVisible()
  await expect(page.getByTestId('diagram-svg')).toContainText('面板刷新')

  await page.getByTestId('diagram-source-discard').click()
  await expect(page.getByTestId('diagram-source-bar')).toHaveCount(0)
  await expect(page.getByTestId('diagram-error')).toHaveCount(0)
  await expect(source).toContainText('F -->|SSE| G[面板刷新]')
})

test('源码编辑：有未处理建议时提示，版本落后不自动覆盖', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openDiagram(page)
  await page.getByTestId('diagram-mode-split').click()

  const source = page.getByTestId('diagram-source-input')
  await source.click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.insertText('flowchart TD\n  A[我的草稿] --> B[未保存]')
  await expect(page.getByTestId('diagram-source-suggestion-warn')).toHaveText('有 1 处待处理建议，保存后可能失效')

  // 在右侧批注栏接受种子建议：工作项被别处改到 r2，编辑器里的草稿保留。
  await page.getByTestId('suggestion-accept-SG-diagram-demo').click()
  await expect(page.getByTestId('suggestion-accept-SG-diagram-demo')).toHaveCount(0)
  await page.getByTestId('diagram-mode-source').click()
  await expect(source).toContainText('我的草稿')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r2')

  await page.getByTestId('diagram-source-save').click()
  await expect(page.getByTestId('diagram-source-error')).toHaveText('文档已被修改，请先放弃或复制你的改动')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r2')

  await page.getByTestId('diagram-source-discard').click()
  await expect(page.getByTestId('diagram-source-error')).toHaveCount(0)
  await expect(source).toContainText('subgraph 核心')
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

    test(`截图基线：源码编辑中 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await page.getByTestId('plan-list-task-T3').hover()
      await page.getByTestId('plan-open-work-item-T3').click()
      await expect(page.getByTestId('diagram-svg').locator('svg')).toBeVisible()
      await page.getByTestId('diagram-mode-split').click()
      await page.getByTestId('diagram-source-input').click()
      await page.keyboard.press('ControlOrMeta+End')
      await page.keyboard.insertText('\n%% 编辑中')
      await expect(page.getByTestId('diagram-source-status')).toHaveText('未保存')
      // 截图不要光标闪烁：先让编辑器失焦。
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      })
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`diagram-source-edit-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
