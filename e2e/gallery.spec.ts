/// <reference lib="dom" />
/**
 * 控件与 token 展示页：每个共享控件、每个颜色角色、每档圆角都在页上，亮 / 暗 × 宽 / 窄截图基线。
 * 改共享控件或 token 时，这里的截图会先变。
 */
import { expect, test } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

const ROLES = [
  'ink', 'muted', 'soft', 'border', 'borderSoft', 'surface', 'surfaceMuted', 'page',
  'accent', 'accentSoft', 'success', 'successSoft', 'warn', 'warnSoft', 'danger', 'dangerSoft', 'model', 'modelSoft',
]

test('展示页列出全部颜色角色，且每个角色都解析到颜色', async ({ page }) => {
  await page.goto('/?view=gallery')
  await expect(page.getByTestId('gallery')).toBeVisible()
  for (const role of ROLES) {
    const chip = page.getByTestId(`swatch-${role}`).locator('.cwl-swatch-chip')
    const bg = await chip.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(bg, role).not.toBe('rgba(0, 0, 0, 0)')
  }
})

test('展示页的菜单可开合，Esc 关闭', async ({ page }) => {
  await page.goto('/?view=gallery')
  await expect(page.getByRole('menu', { name: '示例菜单' })).toBeVisible()
  await page.getByRole('menuitemradio', { name: '按优先级' }).or(page.getByRole('menuitem', { name: '按优先级' })).focus()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu', { name: '示例菜单' })).toBeHidden()
  await page.getByRole('button', { name: '打开菜单' }).click()
  await expect(page.getByRole('menu', { name: '示例菜单' })).toBeVisible()
})

test('字重不超过 500', async ({ page }) => {
  await page.goto('/?view=gallery')
  const heavy = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-testid="gallery"] *'))
      .filter((el) => Number(getComputedStyle(el).fontWeight) > 500)
      .map((el) => el.tagName + '.' + el.className),
  )
  expect(heavy).toEqual([])
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?view=gallery&theme=${theme}`)
      await expect(page.getByTestId('gallery')).toBeVisible()
      await expect(page).toHaveScreenshot(`gallery-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
