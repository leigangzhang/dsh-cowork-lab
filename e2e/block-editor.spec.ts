/**
 * P4 块内编辑（T-0031）：`?view=block-editor` 演示页。
 * 行为：点段落进入 CodeMirror → 全选加粗 → Mod-Enter 保存 → 阅读态出现 <strong>、版本 + 1；
 * Escape 取消不改；同一时刻只有一个块编辑器。
 * 截图基线：编辑中的状态 亮 / 暗 × 宽 / 窄（整页）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openDemo(page: Page): Promise<void> {
  await page.goto('/?view=block-editor&hb=0')
  await expect(page.getByTestId('block-editor-demo')).toBeVisible()
  await expect(page.getByTestId('lab-revision')).toHaveText('r1')
}

test('块内编辑：选中段落加粗，Mod-Enter 保存后出现 strong，版本 + 1', async ({ page }) => {
  await openDemo(page)
  await page.getByTestId('lab-block-3').click()
  await expect(page.getByTestId('block-editor')).toHaveAttribute('data-line-start', '3')

  const input = page.getByTestId('block-editor-input')
  await input.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.getByTestId('block-format-bold').click()
  await page.keyboard.press('ControlOrMeta+Enter')

  await expect(page.getByTestId('lab-revision')).toHaveText('r2')
  const paragraph = page.getByTestId('lab-block-3')
  await expect(paragraph.locator('strong')).toContainText('这是一段可以点击的正文')
})

test('块内编辑：Escape 取消不改，同一时刻只有一个块编辑器', async ({ page }) => {
  await openDemo(page)
  await page.getByTestId('lab-block-3').click()
  await expect(page.getByTestId('block-editor')).toHaveCount(1)

  // 已有编辑器时点别的块不会开第二个。
  await page.getByTestId('lab-block-5').click()
  await expect(page.getByTestId('block-editor')).toHaveCount(1)
  await expect(page.getByTestId('block-editor')).toHaveAttribute('data-line-start', '3')

  await page.getByTestId('block-editor-input').click()
  await page.keyboard.type('不应保存')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('block-editor')).toHaveCount(0)
  await expect(page.getByTestId('lab-revision')).toHaveText('r1')
  await expect(page.getByText('不应保存')).toHaveCount(0)
  await expect(page.getByTestId('lab-block-3')).toContainText('这是一段可以点击的正文')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：块内编辑 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?view=block-editor&hb=0&theme=${theme}`)
      await expect(page.getByTestId('block-editor-demo')).toBeVisible()
      await page.getByTestId('lab-block-3').click()
      await expect(page.getByTestId('block-editor')).toBeVisible()
      await expect(page).toHaveScreenshot(`block-editor-${theme}-${size}.png`, { fullPage: true })
    })
  }
}

test('段落样式下拉改标题级别，按钮按当前格式亮起', async ({ page }) => {
  await openDemo(page)
  await page.getByTestId('lab-block-3').click()
  const style = page.getByTestId('block-format-heading')
  await expect(style).toContainText('正文')
  await style.click()
  await page.getByTestId('block-style-3').click()
  await expect(style).toContainText('标题 3')
  await expect(page.getByTestId('block-editor-input')).toContainText('### ')
  await page.getByTestId('block-format-task').click()
  await expect(page.getByTestId('block-format-task')).toHaveAttribute('aria-pressed', 'true')
  await expect(style).toContainText('正文')
})
