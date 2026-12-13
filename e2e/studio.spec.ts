/**
 * P6 Artifact 工作室（T-0044）：左侧主区 Cowork 标签里的卡片网格 / 列表。
 * 数据在 ?demo=live&main=cowork：W1 文档、W2 图表、W3 画布、W4 手动文档；一份重规划报告；
 * 三份资料（导出示例页、竞品导出流程.png、RFC 4180 链接）。
 * T-0053：按类型给动作——工作项「查看」；报告「查看 / 打开来源」；决策「查看 / 项目记忆」；
 * 输出「预览 / 下载 / 删除」；输入「查看（链接为打开）/ 编辑 / 删除」。
 * 截图基线：默认 / 筛选后 / 列表 / 空状态 / 编辑中（T-0048）/ 决策记录、项目记忆里的决策记录（P7，&decisions=1）× 亮 / 暗 × 宽 / 窄（darwin + linux）。
 */
import { expect, test, type Page } from '@playwright/test'

const VIEWPORTS = {
  wide: { width: 1440, height: 900 },
  narrow: { width: 1024, height: 720 },
} as const

async function openStudio(page: Page, extra = ''): Promise<void> {
  await page.goto(`/?hb=0&demo=live&main=cowork${extra}`)
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await expect(page.getByTestId('artifact-studio')).toBeVisible()
}

test('工作室：类别齐全、计数与代表卡片', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)

  await expect(page.getByTestId('studio-count')).toHaveText('8 项 · 5 项关联会话')
  await expect(page.getByTestId('studio-category-all')).toContainText('8')
  await expect(page.getByTestId('studio-category-report')).toContainText('1')
  await expect(page.getByTestId('studio-category-decision')).toContainText('0')
  await expect(page.getByTestId('studio-category-work-item')).toContainText('4')
  await expect(page.getByTestId('studio-category-output')).toContainText('1')
  await expect(page.getByTestId('studio-category-input')).toContainText('2')

  await expect(page.getByTestId('studio-card-work-item:W1')).toContainText('列表视图设计')
  await expect(page.getByTestId('studio-card-work-item:W1')).toContainText('工作项 · 文档')
  await expect(page.getByTestId('studio-card-work-item:W2')).toContainText('图表')
  await expect(page.getByTestId('studio-card-work-item:W3')).toContainText('画布')
  await expect(page.getByTestId('studio-card-report:PP1')).toContainText('报告 · 重规划')
  await expect(page.getByTestId('studio-card-output:SA1')).toContainText('输出 · HTML')
  await expect(page.getByTestId('studio-card-output:SA1')).toContainText('已关联会话')
  await expect(page.getByTestId('studio-card-input:SA2')).toContainText('输入 · 上传')
  await expect(page.getByTestId('studio-card-input:SA3')).toContainText('输入 · 链接')
})

test('工作室：类别筛选', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  const cards = page.locator('[data-testid^="studio-card-"]')

  await page.getByTestId('studio-category-report').click()
  await expect(cards).toHaveCount(1)
  await expect(page.getByTestId('studio-card-report:PP1')).toBeVisible()

  await page.getByTestId('studio-category-work-item').click()
  await expect(cards).toHaveCount(4)

  await page.getByTestId('studio-category-output').click()
  await expect(cards).toHaveCount(1)
  await expect(page.getByTestId('studio-card-output:SA1')).toBeVisible()

  await page.getByTestId('studio-category-input').click()
  await expect(cards).toHaveCount(2)

  await page.getByTestId('studio-category-all').click()
  await expect(page.getByTestId('studio-source-filter')).toHaveCount(0)
})

test('工作室：网格 / 列表切换', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await expect(page.getByTestId('artifact-studio')).toHaveAttribute('data-view', 'grid')

  await page.getByTestId('studio-view-list').click()
  await expect(page.getByTestId('artifact-studio')).toHaveAttribute('data-view', 'list')
  await expect(page.getByTestId('studio-entries')).toHaveClass(/cwl-studio-list/)

  await page.getByTestId('studio-view-grid').click()
  await expect(page.getByTestId('studio-entries')).toHaveClass(/cwl-studio-grid/)
})

test('工作室：文档与图表缩略图是渲染结果，不显示源码', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await expect(page.getByTestId('studio-card-work-item:W1').locator('.cwl-studio-doc h1')).toBeVisible()
  await expect(page.getByTestId('studio-card-work-item:W2').locator('.cwl-studio-diagram svg')).toBeVisible()
  await expect(page.locator('.cwl-studio-md')).toHaveCount(0)
})

test('工作室：按名称或文件名搜索；列表视图每行同高', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  const cards = page.locator('[data-testid^="studio-card-"]')
  const total = await cards.count()

  await page.getByTestId('studio-search').fill('rfc')
  await expect(cards).toHaveCount(1)
  await expect(page.getByTestId('studio-card-input:SA3')).toBeVisible()
  await page.getByTestId('studio-search').fill('没有这个文件')
  await expect(page.getByTestId('studio-empty')).toBeVisible()
  await page.getByTestId('studio-search').fill('')
  await expect(cards).toHaveCount(total)

  await page.getByTestId('studio-view-list').click()
  const heights = await cards.evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)))
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1)
})

test('工作室：添加链接资料；地址不合法时显示中文错误', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)

  await page.getByTestId('studio-add-open').click()
  await expect(page.getByTestId('studio-form')).toBeVisible()
  await page.getByTestId('studio-form-source-link').click()

  await page.getByTestId('studio-form-title').fill(' 新链接资料 ')
  await page.getByTestId('studio-form-location').fill('ftp://example.com/rfc')
  await page.getByTestId('studio-form-submit').click()
  await expect(page.getByTestId('studio-form-error')).toHaveText('链接资料必须以 http:// 或 https:// 开头。')

  await page.getByTestId('studio-form-location').fill('https://example.com/new')
  await page.getByTestId('studio-form-submit').click()
  await expect(page.getByTestId('studio-form')).toHaveCount(0)
  await expect(page.getByTestId('studio-count')).toContainText('9 项')
  await expect(page.getByTestId('studio-card-input:SA4')).toContainText('新链接资料')
  await expect(page.getByTestId('studio-card-input:SA4')).toContainText('未绑定')
})

test('工作室：删除资料需要内联确认', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)

  await page.getByTestId('studio-delete-input:SA2').click()
  await expect(page.getByTestId('studio-card-input:SA2')).toContainText('确认删除')
  await page.getByTestId('studio-delete-confirm-input:SA2').click()
  await expect(page.getByTestId('studio-card-input:SA2')).toHaveCount(0)
  await expect(page.getByTestId('studio-count')).toContainText('7 项')
})

test('工作室：拖文件进来登记为未绑定输入资料', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)

  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['demo'], '拖放示例.png', { type: 'image/png' }))
    return transfer
  })
  await page.getByTestId('studio-dropzone').dispatchEvent('drop', { dataTransfer })

  await expect(page.getByTestId('studio-count')).toContainText('9 项')
  await expect(page.getByTestId('studio-card-input:SA4')).toContainText('拖放示例.png')
  await expect(page.getByTestId('studio-card-input:SA4')).toContainText('未绑定')
})

test('工作室：点工作项在右侧栏打开工作项标签；打开来源切到计划并选中对应任务', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await expect(page.getByTestId('studio-open-work-item:W1')).toHaveText('查看')
  await expect(page.getByTestId('studio-source-work-item:W1')).toHaveText('打开来源')
  await page.getByTestId('studio-source-work-item:W1').click()
  await expect(page.getByTestId('dag-detail')).toBeVisible()
  await expect(page.getByTestId('dag-detail')).toContainText('T4')
  await page.getByTestId('studio-open-work-item:W1').click()
  await expect(page.getByTestId('sidebar-tab-work-item:W1')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('annotated-document')).toBeVisible()
})

test('工作室：报告「查看」与「打开来源」切到计划并定位到对应收件箱条目', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await expect(page.getByTestId('studio-card-report:PP1')).toContainText('打开来源')
  await page.getByTestId('studio-open-report:PP1').click()
  await expect(page.getByTestId('panel-tab-topics')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('topics-inbox-card-I3')).toBeInViewport()

  await page.getByTestId('panel-tab-plan').click()
  await page.getByTestId('studio-source-report:PP1').click()
  await expect(page.getByTestId('panel-tab-topics')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('topics-inbox-card-I3')).toBeInViewport()
})

test('工作室：输出卡动作是预览 / 下载 / 删除，没有编辑', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await expect(page.getByTestId('studio-open-output:SA1')).toHaveText('预览')
  await expect(page.getByTestId('studio-download-output:SA1')).toHaveText('下载')
  await expect(page.getByTestId('studio-delete-output:SA1')).toHaveText('删除')
  await expect(page.getByTestId('studio-edit-open-output:SA1')).toHaveCount(0)

  await page.getByTestId('studio-open-output:SA1').click()
  await expect(page.getByTestId('studio-preview')).toContainText('out/demo/export-demo.html')
  await page.getByTestId('studio-preview-close').click()

  // 下载 = 打开资料地址。
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByTestId('studio-download-output:SA1').click(),
  ])
  await popup.waitForLoadState('domcontentloaded').catch(() => undefined)
  expect(popup.url()).toContain('/out/demo/export-demo.html')
  await popup.close()
})

test('工作室：输入卡动作按来源分（查看 / 打开 + 编辑 + 删除）', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await expect(page.getByTestId('studio-open-input:SA2')).toHaveText('查看')
  await expect(page.getByTestId('studio-edit-open-input:SA2')).toHaveText('编辑')
  await expect(page.getByTestId('studio-delete-input:SA2')).toHaveText('删除')
  await expect(page.getByTestId('studio-open-input:SA3')).toHaveText('打开')
  await expect(page.getByTestId('studio-edit-open-input:SA3')).toHaveText('编辑')
  await expect(page.getByTestId('studio-delete-input:SA3')).toHaveText('删除')

  await page.getByTestId('studio-open-input:SA2').click()
  await expect(page.getByTestId('studio-preview')).toContainText('uploads/竞品导出流程.png')
})

test('工作室：空状态', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page, '&studio=empty')
  await expect(page.getByTestId('studio-empty')).toBeVisible()
  await expect(page.getByTestId('studio-empty')).toContainText('工作室里还没有条目')
  await expect(page.getByTestId('studio-card-work-item:W1')).toHaveCount(0)
})

test('资料编辑：改标题后卡片更新；没改动提示', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await page.getByTestId('studio-edit-open-input:SA3').click()
  await expect(page.getByTestId('studio-edit-input:SA3')).toBeVisible()
  await page.getByTestId('studio-edit-save').click()
  await expect(page.getByTestId('studio-edit-error')).toHaveText('没有改动。')
  await page.getByTestId('studio-edit-title').fill('RFC 4180（CSV）')
  await page.getByTestId('studio-edit-save').click()
  await expect(page.getByTestId('studio-edit-input:SA3')).toHaveCount(0)
  await expect(page.getByTestId('studio-card-input:SA3').locator('.cwl-studio-card-title')).toHaveText('RFC 4180（CSV）')
})

test('资料编辑：改角色后跟到对应类别', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await page.getByTestId('studio-category-input').click()
  await page.getByTestId('studio-edit-open-input:SA2').click()
  await page.getByTestId('studio-edit-role-output').click()
  await page.getByTestId('studio-edit-save').click()
  await expect(page.getByTestId('studio-category-output')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('studio-card-output:SA2')).toBeVisible()
  await expect(page.getByTestId('studio-category-input')).toContainText('1')
})

test('资料编辑：链接改成非 http 地址报错，取消收起', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await page.getByTestId('studio-edit-open-input:SA3').click()
  await page.getByTestId('studio-edit-location').fill('ftp://example.com/rfc4180')
  await page.getByTestId('studio-edit-save').click()
  await expect(page.getByTestId('studio-edit-error')).toHaveText('链接资料必须以 http:// 或 https:// 开头。')
  await page.getByTestId('studio-edit-cancel').click()
  await expect(page.getByTestId('studio-edit-input:SA3')).toHaveCount(0)
  await expect(page.getByTestId('studio-card-input:SA3')).toContainText('RFC 4180 CSV 规范')
})

test('工作室：决策记录「项目记忆」切到右侧项目记忆标签', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page, '&decisions=1')
  await page.getByTestId('studio-category-decision').click()
  await expect(page.getByTestId('studio-card-decision:D1')).toContainText('项目记忆')
  await page.getByTestId('studio-memory-decision:D1').click()
  await expect(page.getByTestId('panel-tab-memory')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('project-memory')).toBeVisible()
})

test('工作室：决策记录类别（P7 第 8 项，&decisions=1）', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page, '&decisions=1')
  await expect(page.getByTestId('studio-category-decision')).toContainText('3')
  await expect(page.getByTestId('studio-category-work-item')).toContainText('4')
  await page.getByTestId('studio-category-decision').click()
  const cards = page.locator('[data-testid^="studio-card-"]')
  await expect(cards).toHaveCount(3)
  await expect(page.getByTestId('studio-card-decision:D1')).toContainText('决策记录 · 架构')
  await expect(page.getByTestId('studio-card-decision:D1')).toContainText('已落地')
  await expect(page.getByTestId('studio-card-decision:D2')).toContainText('已驳回')
  await expect(page.getByTestId('studio-card-decision:D3')).toContainText('提案')

  await page.getByTestId('studio-open-decision:D1').first().click()
  await expect(page.getByTestId('sidebar-tab-work-item:DW1')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('host-sidebar')).toContainText('.agents/notes/implemented/architecture/')
  await expect(page.getByTestId('host-sidebar')).toContainText('考虑过的替代方案')

  await page.getByTestId('sidebar-tab-cowork').click()
  await page.getByTestId('panel-tab-activity').click()
  await page.getByTestId('activity-filter-rule').click()
  await expect(page.locator('.cwl-act-row', { hasText: '决策 · 落地' })).toContainText('合并许可走模拟的合并锁与 git')
  await expect(page.locator('.cwl-act-row', { hasText: '决策 · 驳回' })).toContainText('画布暗色逐元素换色')

  // 项目记忆：规则下面列出决策记录，点标题打开正文。
  await page.getByTestId('panel-tab-memory').click()
  const decisions = page.getByTestId('project-memory-decisions')
  await expect(decisions.locator('.cwl-memory-item')).toHaveCount(3)
  await expect(page.getByTestId('project-memory-decision-D2')).toContainText('已驳回')
  await expect(page.getByTestId('project-memory-decision-D2')).toContainText('功能')
  await page.getByTestId('project-memory-decision-open-D3').click()
  await expect(page.getByTestId('sidebar-tab-work-item:DW3')).toHaveAttribute('aria-selected', 'true')
})

for (const theme of ['light', 'dark'] as const) {
  for (const [size, viewport] of Object.entries(VIEWPORTS)) {
    test(`截图基线：默认 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&main=cowork&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await expect(page.getByTestId('studio-card-work-item:W1')).toBeVisible()
      await expect(page.getByTestId('studio-card-input:SA3')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-default-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：筛选后 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&main=cowork&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('studio-category-report').click()
      await expect(page.getByTestId('studio-card-report:PP1')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-filtered-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：列表 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&main=cowork&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('studio-view-list').click()
      await expect(page.getByTestId('artifact-studio')).toHaveAttribute('data-view', 'list')
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-list-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：空状态 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&main=cowork&theme=${theme}&studio=empty`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await expect(page.getByTestId('studio-empty')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-empty-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：决策记录 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&main=cowork&theme=${theme}&decisions=1`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('studio-category-decision').click()
      await expect(page.getByTestId('studio-card-decision:D3')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-decisions-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：项目记忆里的决策记录 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&main=cowork&theme=${theme}&decisions=1`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('panel-tab-memory').click()
      await expect(page.getByTestId('project-memory-decision-D3')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-memory-decisions-${theme}-${size}.png`, { fullPage: true })
    })

    test(`截图基线：编辑中 / ${theme} / ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto(`/?hb=0&demo=live&main=cowork&theme=${theme}`)
      await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
      await page.getByTestId('studio-edit-open-input:SA3').click()
      await expect(page.getByTestId('studio-edit-input:SA3')).toBeVisible()
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`studio-editing-${theme}-${size}.png`, { fullPage: true })
    })
  }
}

test('工作室：添加资料弹窗里选本地文件，逐个登记为上传资料', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.wide)
  await openStudio(page)
  await page.getByTestId('studio-add-open').click()
  await expect(page.getByTestId('studio-form-submit')).toBeDisabled()
  await page.getByTestId('studio-form-file').setInputFiles([
    { name: '需求.md', mimeType: 'text/markdown', buffer: Buffer.from('# a') },
    { name: '数据.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b') },
  ])
  await expect(page.getByTestId('studio-form-picked')).toHaveCount(2)
  await page.getByTestId('studio-form-submit').click()
  await expect(page.getByTestId('studio-form')).toHaveCount(0)
  await expect(page.getByTestId('artifact-studio')).toContainText('需求.md')
  await expect(page.getByTestId('artifact-studio')).toContainText('数据.csv')
})
