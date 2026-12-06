/**
 * P6 画布工作项（T-0040）：缩略图先出现、查看 / 编辑、按元素建议、元素批注。
 * 演示数据在 ?demo=live 的 T2：W3 画布工作项 + 固定 id 的按元素建议和元素批注。
 * e2e 不允许外网请求：拦截并记录所有非本机请求，字体走 build 复制到 /excalidraw-assets/ 的本地文件。
 * 截图基线：查看态（含建议列表）/ 编辑态 / 缩略图态 × 亮 / 暗 × 宽 / 窄（darwin）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

const externalRequests: string[] = []

test.beforeEach(async ({ page }) => {
  externalRequests.length = 0
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.startsWith('http://127.0.0.1:4173/') || url.startsWith('http://localhost:4173/')) {
      await route.continue()
      return
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      externalRequests.push(url)
      await route.abort()
      return
    }
    await route.continue()
  })
})

test.afterEach(() => {
  expect(externalRequests, '画布不应发出外网请求').toEqual([])
})

/** 从计划列表打开 T2 的画布工作项 W3。 */
async function openCanvas(page: Page, extra = ''): Promise<void> {
  await page.goto(`/?hb=0&demo=live${extra}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-list').click()
  await page.getByTestId('plan-list-task-T2').hover()
  await page.getByTestId('plan-open-work-item-T2').click()
  await expect(page.getByTestId('canvas-view')).toBeVisible()
}

async function waitForCanvas(page: Page): Promise<void> {
  await expect(page.getByTestId('canvas-view')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 })
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.waitForTimeout(250)
}

function viewportOf(raw: string | null): { scrollX: number; scrollY: number; zoom: number; offsetLeft: number; offsetTop: number } {
  const parsed: unknown = JSON.parse(raw ?? '{}')
  if (typeof parsed !== 'object' || parsed === null) throw new Error('canvas-viewport 不是对象')
  const value = parsed as Record<string, unknown>
  const number = (key: string): number => typeof value[key] === 'number' ? value[key] : 0
  return {
    scrollX: number('scrollX'),
    scrollY: number('scrollY'),
    zoom: number('zoom'),
    offsetLeft: number('offsetLeft'),
    offsetTop: number('offsetTop'),
  }
}

/** 画布元素（box-b）在页面上的中心点：场景坐标 (360, 120)。 */
async function boxBCenter(page: Page): Promise<{ x: number; y: number }> {
  const viewport = viewportOf(await page.getByTestId('canvas-view').getAttribute('data-viewport'))
  const stage = await page.getByTestId('canvas-stage').boundingBox()
  if (stage === null) throw new Error('找不到画布舞台')
  return {
    x: stage.x + (360 + viewport.scrollX) * viewport.zoom + viewport.offsetLeft,
    y: stage.y + (120 + viewport.scrollY) * viewport.zoom + viewport.offsetTop,
  }
}

test('画布：缩略图先出现，Excalidraw 就绪后替换', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page)
  await expect(page.getByTestId('canvas-thumbnail')).toBeVisible()
  await waitForCanvas(page)
  await expect(page.getByTestId('canvas-thumbnail')).toHaveCount(0)
  await expect(page.getByTestId('canvas-stage').locator('.excalidraw')).toBeVisible()
})

test('画布：查看 / 编辑切换；打开不产生新版本', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page)
  await waitForCanvas(page)
  await expect(page.getByTestId('work-item-revision')).toHaveText('r1')
  await expect(page.getByTestId('canvas-view')).toHaveAttribute('data-mode', 'view')

  await page.getByTestId('canvas-mode-edit').click()
  await expect(page.getByTestId('canvas-view')).toHaveAttribute('data-mode', 'edit')
  await page.getByTestId('canvas-mode-view').click()
  await expect(page.getByTestId('canvas-view')).toHaveAttribute('data-mode', 'view')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r1')
})

test('画布：接受按元素建议后版本 + 1、场景改变；拒绝不改版本', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page)
  await waitForCanvas(page)
  const before = await page.getByTestId('canvas-view').getAttribute('data-scene-hash')
  await expect(page.getByTestId('canvas-suggestion-SG-canvas-demo')).toBeVisible()
  await page.getByTestId('canvas-accept-SG-canvas-demo').click()
  await expect(page.getByTestId('work-item-revision')).toHaveText('r2')
  await expect.poll(async () => page.getByTestId('canvas-view').getAttribute('data-scene-hash')).not.toBe(before)
  await expect(page.getByTestId('canvas-suggestion-SG-canvas-demo')).toHaveCount(0)
  await expect(page.getByTestId('work-item-tab')).toHaveAttribute('data-suggestions', '0')
  await waitForCanvas(page)

  // 第二份页面验证拒绝路径。
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-list').click()
  await page.getByTestId('plan-list-task-T2').hover()
  await page.getByTestId('plan-open-work-item-T2').click()
  await waitForCanvas(page)
  await page.getByTestId('canvas-reject-SG-canvas-demo').click()
  await expect(page.getByTestId('canvas-suggestion-SG-canvas-demo')).toHaveCount(0)
  await expect(page.getByTestId('work-item-revision')).toHaveText('r1')
})

test('画布：加元素批注后元素旁出现圆点，点开显示讨论串', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page)
  await waitForCanvas(page)
  await page.getByTestId('canvas-mode-edit').click()

  const center = await boxBCenter(page)
  await page.mouse.click(center.x, center.y)
  // 中心落在文字元素 text-b 上；矩形被文字覆盖，选中的就是文字。
  await expect(page.getByTestId('canvas-detail')).toContainText('text-b')
  await page.getByTestId('canvas-annotate').click()
  await page.getByTestId('canvas-annotation-input').fill('这个框再宽一点')
  await page.getByTestId('canvas-annotation-save').click()

  const dot = page.getByTestId('canvas-dot-text-b')
  await expect(dot).toBeVisible()
  await expect(dot).toHaveText('1')
  await expect(page.getByTestId('work-item-thread-count')).toHaveText('批注 2')

  await dot.click()
  await expect(page.getByTestId('canvas-threads')).toBeVisible()
  await expect(page.getByTestId('canvas-threads')).toContainText('这个框再宽一点')
})

test('画布：编辑拖动元素后 800ms 防抖保存，版本 +1', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page)
  await waitForCanvas(page)
  await page.getByTestId('canvas-mode-edit').click()
  const viewport = viewportOf(await page.getByTestId('canvas-view').getAttribute('data-viewport'))
  const stage = await page.getByTestId('canvas-stage').boundingBox()
  if (stage === null) throw new Error('找不到画布舞台')
  const start = {
    x: stage.x + (55 + viewport.scrollX) * viewport.zoom + viewport.offsetLeft,
    y: stage.y + (90 + viewport.scrollY) * viewport.zoom + viewport.offsetTop,
  }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 30, start.y + 20, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByTestId('work-item-revision')).toHaveText('r2', { timeout: 5_000 })
  await expect(page.getByTestId('canvas-save-error')).toHaveCount(0)
})

test('画布：查看态点元素加批注，不进入编辑也不改版本', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page)
  await waitForCanvas(page)
  await expect(page.getByTestId('canvas-view')).toHaveAttribute('data-mode', 'view')
  const viewport = viewportOf(await page.getByTestId('canvas-view').getAttribute('data-viewport'))
  const stage = await page.getByTestId('canvas-stage').boundingBox()
  if (stage === null) throw new Error('找不到画布舞台')
  // box-a 左下角 (55, 150)，避开文字元素。
  await page.mouse.click(
    stage.x + (55 + viewport.scrollX) * viewport.zoom + viewport.offsetLeft,
    stage.y + (150 + viewport.scrollY) * viewport.zoom + viewport.offsetTop,
  )
  await expect(page.getByTestId('canvas-detail')).toContainText('box-a')
  await expect(page.getByTestId('canvas-picked')).toBeVisible()
  await page.getByTestId('canvas-annotate').click()
  await page.getByTestId('canvas-annotation-input').fill('查看态批注')
  await page.getByTestId('canvas-annotation-save').click()
  await expect(page.getByTestId('canvas-dot-box-a')).toBeVisible()
  await expect(page.getByTestId('work-item-thread-count')).toHaveText('批注 2')
  await expect(page.getByTestId('work-item-revision')).toHaveText('r1')
  await page.getByTestId('canvas-dot-box-a').click()
  await expect(page.getByTestId('canvas-threads')).toContainText('查看态批注')
})

test('画布：暗色主题跟随壳，Excalidraw 使用暗色画布', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page, '&theme=dark')
  await waitForCanvas(page)
  await expect(page.getByTestId('canvas-view')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByTestId('canvas-stage').locator('.excalidraw')).toHaveClass(/theme--dark/)
})

test('画布：悬停按元素建议时在画布上框出涉及元素', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openCanvas(page)
  await waitForCanvas(page)
  await page.getByTestId('canvas-suggestion-SG-canvas-demo').hover()
  await expect(page.getByTestId('canvas-highlight-box-a')).toBeVisible()
  await expect(page.getByTestId('canvas-highlight-text-a')).toBeVisible()
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：查看态 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await page.getByTestId('plan-list-task-T2').hover()
      await page.getByTestId('plan-open-work-item-T2').click()
      await waitForCanvas(page)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`canvas-view-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：编辑态 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await page.getByTestId('plan-list-task-T2').hover()
      await page.getByTestId('plan-open-work-item-T2').click()
      await waitForCanvas(page)
      await page.getByTestId('canvas-mode-edit').click()
      await page.waitForTimeout(250)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`canvas-edit-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：缩略图态 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}&canvasThumbnail=1`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-list').click()
      await page.getByTestId('plan-list-task-T2').hover()
      await page.getByTestId('plan-open-work-item-T2').click()
      await expect(page.getByTestId('canvas-thumbnail')).toBeVisible()
      await expect(page.getByTestId('canvas-view')).toHaveAttribute('data-ready', 'false')
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`canvas-thumbnail-${theme}-${size}.png`, { fullPage: true })
    })
  }
}
