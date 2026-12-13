/**
 * P6 补充：右侧 Cowork 面板「活动」标签（T-0046）。数据在 ?demo=live：计划、主题、资料、规则四类
 * 合并类在 `&merge=1`（P7 第 6 项：模拟合并锁与 git，T1 走完 merge_ready → done）。默认显示最近 7 条，其余收进「更早 N 条」。
 * 截图基线：默认 / 筛选后 / 展开 × 亮 / 暗 × 宽 / 窄。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openActivity(page: Page, theme: 'light' | 'dark' = 'light'): Promise<void> {
  await page.goto(`/?hb=0&demo=live&theme=${theme}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  await page.getByTestId('panel-tab-activity').click()
  await expect(page.getByTestId('activity-stream')).toHaveAttribute('data-loaded', 'true')
}

const rows = (page: Page) => page.getByTestId('activity-stream').locator('.cwl-act-row')

test('活动流：按天分组，默认 7 条，展开更早', async ({ page }) => {
  await openActivity(page)
  await expect(page.locator('.cwl-act-day').first()).toContainText('今天')
  await expect(rows(page)).toHaveCount(7)
  const more = page.getByTestId('activity-more')
  await expect(more).toHaveText(/更早 \d+ 条/)
  const total = 7 + Number((await more.innerText()).match(/\d+/)?.[0])
  await expect(page.locator('.cwl-act-day-count').first()).toHaveText(`${total} 条`)
  await more.click()
  await expect(rows(page)).toHaveCount(total)
  await expect(page.getByTestId('activity-more')).toHaveCount(0)
  for (const category of ['plan', 'topic', 'asset', 'rule']) {
    await expect(page.locator(`.cwl-act-row[data-category="${category}"]`).first()).toBeVisible()
  }
})

test('活动流：类别筛选', async ({ page }) => {
  await openActivity(page)
  await page.getByTestId('activity-filter-rule').click()
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page).first()).toContainText('新规则 r1：不要改 docs/protocol.md')
  await page.getByTestId('activity-filter-topic').click()
  await expect(page.locator('.cwl-act-row:not([data-category="topic"])')).toHaveCount(0)
  await page.getByTestId('activity-filter-merge').click()
  await expect(page.getByTestId('activity-none')).toBeVisible()
})

test('活动流：链接跳转到工作项、计划与左侧工作室', async ({ page }) => {
  await openActivity(page)
  const workItemRow = page.locator('.cwl-act-row', { hasText: '列表视图 有新建议' }).first()
  await workItemRow.getByRole('button', { name: '查看' }).click()
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveAttribute('aria-selected', 'true')

  await page.getByTestId('sidebar-tab-cowork').click()
  await expect(page.getByTestId('activity-stream')).toBeVisible()
  await page.getByTestId('activity-filter-rule').click()
  await rows(page).first().getByRole('button', { name: '计划' }).click()
  await expect(page.getByTestId('plan-views')).toBeVisible()

  await page.getByTestId('panel-tab-activity').click()
  await page.getByTestId('activity-open-studio').click()
  await expect(page.getByTestId('artifact-studio')).toBeVisible()
})

test('活动流：合并演示里五类都有，合并条目来自合并流程', async ({ page }) => {
  await page.goto('/?hb=0&demo=live&merge=1')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  await page.getByTestId('panel-tab-activity').click()
  await page.getByTestId('activity-more').click()
  for (const category of ['plan', 'topic', 'merge', 'asset', 'rule']) {
    await expect(page.locator(`.cwl-act-row[data-category="${category}"]`).first()).toBeVisible()
  }
  await page.getByTestId('activity-filter-merge').click()
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page).first()).toContainText('T1 收件箱统一来源 合入 main · merge-1')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：默认 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openActivity(page, theme)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`activity-default-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：筛选后 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openActivity(page, theme)
      await page.getByTestId('activity-filter-topic').click()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`activity-filtered-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：展开 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openActivity(page, theme)
      await page.getByTestId('activity-more').click()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`activity-expanded-${theme}-${size}.png`, { fullPage: true })
    })
  }
}

test('活动流：插话直接执行，可在活动流撤回（P7 第 7 项，&interject=1）', async ({ page }) => {
  await page.goto('/?hb=0&demo=live&interject=1')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  await page.getByTestId('panel-tab-activity').click()
  await expect(page.getByTestId('activity-stream')).toHaveAttribute('data-loaded', 'true')

  const policyRow = page.locator('.cwl-act-row', { hasText: '插话 · 规则' })
  await expect(policyRow).toContainText('提交信息一律用中文')
  await expect(page.locator('.cwl-act-row', { hasText: '新规则 r2：提交信息一律用中文' })).toBeVisible()
  const requestRow = page.locator('.cwl-act-row', { hasText: '插话 · 新需求' })
  await expect(requestRow.getByRole('button', { name: '撤回' })).toBeVisible()

  await policyRow.getByRole('button', { name: '撤回' }).click()
  await expect(page.locator('.cwl-act-row', { hasText: '插话 · 撤回' })).toContainText('已撤回：提交信息一律用中文')
  await expect(policyRow.getByRole('button', { name: '撤回' })).toHaveCount(0)
  await expect(requestRow.getByRole('button', { name: '撤回' })).toBeVisible()
})

test('演示时钟：种子跑完后随心跳前进（P7 遗留第 11 条），hb=0 时不动', async ({ page }) => {
  await page.goto('/?hb=500&demo=live')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  const panel = page.getByTestId('cowork-panel')
  const first = Date.parse((await panel.getAttribute('data-now')) ?? '')
  await expect(page.getByTestId('stream-heartbeats')).not.toHaveAttribute('data-count', '0')
  await expect.poll(async () => Date.parse((await panel.getAttribute('data-now')) ?? '') - first).toBeGreaterThanOrEqual(1000)

  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  const still = await panel.getAttribute('data-now')
  await page.waitForTimeout(600)
  await expect(panel).toHaveAttribute('data-now', still ?? '')
})

test('会话巡检（P7，&inspect=1）：R1 提醒会话、R7 进收件箱', async ({ page }) => {
  await page.goto('/?hb=0&demo=live&inspect=1')
  await expect(page.getByTestId('plan-views')).toBeVisible()
  await page.getByTestId('panel-tab-topics').click()
  await expect(page.locator('.cwl-topics-card', { hasText: '仓库开关或越权合并' })).toBeVisible()
  await page.getByTestId('panel-tab-activity').click()
  await expect(page.locator('.cwl-act-row', { hasText: '看门狗 · R1' })).toContainText('已提醒会话')
  const r7 = page.locator('.cwl-act-row', { hasText: '看门狗 · R7' })
  await expect(r7).toContainText('进收件箱')
  await r7.getByRole('button', { name: '收件箱' }).click()
  await expect(page.getByTestId('topics-inbox')).toBeVisible()
})
