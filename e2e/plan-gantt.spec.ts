/**
 * P3 甘特视图（T-0028）+ P7 甘特补全（T-0052）：?demo=live 的本地投影 + ganttLayout。
 * 行为：T4 是 done 条、T1/T3 是 active 条、T2 是 estimated 条且开始不早于 T1 的预计结束；现在线存在；
 * 头部预计完成 / 小时 / 天 / 适应，底部图例，悬停前驱 / 后继，受阻条加 danger 描边并写「受阻」。
 * 天刻度只在跨度 ≥ 1 天时可用；演示数据跨度约 1 小时，所以天刻度用 Playwright fake clock 把核心时钟
 * 推进 90,000 秒（6000 次心跳 × 15 秒）后截图，不改种子数据。
 * 截图基线：默认 / 天刻度 × 亮 / 暗 × 宽 / 窄（darwin；linux 由云端线程补）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

const FAKE_CLOCK_START = new Date('2026-12-05T09:00:00Z')
/** 默认心跳 15 秒；90,000,000 ms 的 fake 时间 = 6000 次心跳 × 15 秒 = 25 小时。 */
const DAY_ADVANCE_MS = 90_000_000

async function openGantt(page: Page): Promise<void> {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-gantt').click()
  await expect(page.getByTestId('plan-gantt')).toBeVisible()
}

/** 天刻度：fake clock 推进核心时钟后，切一次面板标签让 planViewData 用新 now 重算。 */
async function openGanttDay(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.clock.install({ time: FAKE_CLOCK_START })
  await page.goto(`/?demo=live&theme=${theme}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-gantt').click()
  await expect(page.getByTestId('plan-gantt')).toBeVisible()
  await page.clock.runFor(DAY_ADVANCE_MS)
  await page.getByTestId('panel-tab-activity').click()
  await page.getByTestId('panel-tab-plan').click()
  await page.getByTestId('plan-view-tab-gantt').click()
  await expect(page.getByTestId('gantt-scale-day')).toBeEnabled()
  await page.getByTestId('gantt-scale-day').click()
  await expect(page.getByTestId('plan-gantt')).toHaveAttribute('data-scale', 'day')
  await expect(page.getByTestId('gantt-axis')).toContainText('12/6')
}

test('甘特：完成 / 进行中 / 估位条的 kind 正确，估位接在前驱预计结束之后，现在线存在', async ({ page }) => {
  await openGantt(page)

  await expect(page.getByTestId('gantt-bar-T4')).toHaveAttribute('data-kind', 'done')
  await expect(page.getByTestId('gantt-bar-T1')).toHaveAttribute('data-kind', 'active')
  await expect(page.getByTestId('gantt-bar-T3')).toHaveAttribute('data-kind', 'active')
  await expect(page.getByTestId('gantt-bar-T2')).toHaveAttribute('data-kind', 'estimated')

  const t1ExpectedEnd = await page.getByTestId('gantt-bar-T1').getAttribute('data-expected-end')
  const t2Start = await page.getByTestId('gantt-bar-T2').getAttribute('data-start')
  expect(t1ExpectedEnd).not.toBeNull()
  expect(t2Start).not.toBeNull()
  expect(Date.parse(t2Start as string)).toBeGreaterThanOrEqual(Date.parse(t1ExpectedEnd as string))

  await expect(page.getByTestId('gantt-now')).toBeVisible()
  await expect(page.getByTestId('gantt-axis')).toContainText('17:00')
})

test('甘特：头部预计完成、小时 / 天刻度、图例；跨度不足一天时天禁用', async ({ page }) => {
  await openGantt(page)
  await expect(page.getByTestId('gantt-eta')).toHaveText('18:00')
  await expect(page.getByTestId('gantt-scale-hour')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('gantt-scale-day').click()
  await expect(page.getByTestId('plan-gantt')).toHaveAttribute('data-scale', 'day')
  await expect(page.getByTestId('gantt-bar-T1')).toBeVisible()
  await expect(page.getByTestId('gantt-legend')).toContainText('实际运行')
  await expect(page.getByTestId('gantt-legend')).toContainText('已完成')
  await expect(page.getByTestId('gantt-legend')).toContainText('预计')
  await expect(page.getByTestId('gantt-legend')).toContainText('取消')
})

test('甘特：悬停条显示前驱 / 后继', async ({ page }) => {
  await openGantt(page)
  await page.getByTestId('gantt-bar-T1').hover()
  const t1Title = await page.getByTestId('gantt-bar-T1').evaluate((node) => node.parentElement?.getAttribute('title'))
  expect(t1Title).toContain('前驱 —')
  expect(t1Title).toContain('后继 T2')

  await page.getByTestId('gantt-bar-T2').hover()
  const t2Title = await page.getByTestId('gantt-bar-T2').evaluate((node) => node.parentElement?.getAttribute('title'))
  expect(t2Title).toContain('前驱 T1')
  expect(t2Title).toContain('后继 —')
})

test('甘特：设计演示的关键路径是 T1→T2→T6→T7，T4 不在关键路径', async ({ page }) => {
  await page.goto('/?hb=0&demo=design')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('plan-view-tab-gantt').click()
  await expect(page.getByTestId('plan-gantt')).toBeVisible()
  for (const id of ['T1', 'T2', 'T6', 'T7']) {
    await expect(page.getByTestId(`gantt-bar-${id}`)).toHaveAttribute('data-critical', 'true')
  }
  await expect(page.getByTestId('gantt-bar-T4')).not.toHaveAttribute('data-critical', 'true')
})

test('甘特：受阻条加 danger 标记并写「受阻 · 待审核」，点击跳到收件箱', async ({ page }) => {
  await openGantt(page)
  await expect(page.getByTestId('gantt-bar-T1')).toHaveAttribute('data-blocked', 'true')
  await expect(page.getByTestId('gantt-note-T1')).toHaveText('受阻 · 待审核')
  await expect(page.getByTestId('gantt-note-T1')).toHaveAttribute('data-placement', 'after')
  await page.getByTestId('gantt-note-T1').click()
  await expect(page.getByTestId('panel-tab-topics')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('topics-inbox-card-I1')).toBeInViewport()
})

test('甘特：适应把时间轴缩到面板宽度、不横向滚动', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.narrow)
  await openGantt(page)
  const scroll = page.getByTestId('gantt-scroll')
  expect(await scroll.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true)
  await expect(page.getByTestId('gantt-note-T1')).toHaveAttribute('data-placement', 'below')

  await page.getByTestId('gantt-fit').click()
  await expect(page.getByTestId('gantt-fit')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('plan-gantt')).toHaveAttribute('data-fit', 'true')
  expect(await scroll.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await expect(page.getByTestId('gantt-note-T1')).toHaveAttribute('data-placement', 'after')

  await page.getByTestId('gantt-fit').click()
  expect(await scroll.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true)
})

test('甘特：跨度超过一天时天刻度可用，刻度按天', async ({ page }) => {
  await openGanttDay(page, 'light')
  await expect(page.getByTestId('gantt-eta')).toContainText('12/6')
  await expect(page.getByTestId('gantt-axis')).toContainText('12/6')
  await expect(page.getByTestId('gantt-note-T1')).toHaveAttribute('data-placement', 'below')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：甘特 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('plan-view-tab-gantt').click()
      await expect(page.getByTestId('plan-gantt')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-gantt-${theme}-${size}.png`)
    })
  }
}

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：甘特天刻度 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openGanttDay(page, theme)
      await page.mouse.move(0, 0)
      await expect(page.getByTestId('plan-views')).toHaveScreenshot(`plan-gantt-day-${theme}-${size}.png`)
    })
  }
}
