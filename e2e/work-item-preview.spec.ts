/**
 * 工作项阅读态的建议预览（P7）：预览写进正文 DOM 后，文档改版时必须和新版本源码一致。
 *
 * 设计稿 W1 同时有整块新增（SG1，表格下方 BOM 说明）和行内替换（SG2，邮件→站内通知）。
 * 两条用例分别先接受其中一条，检查另一条预览仍存在、正文没有重复/残留片段，再全部接受后收干净；
 * 每次都把阅读态正文（去掉预览节点）和新版本源码的纯文本渲染结果逐字比较。
 */
import { expect, test, type Page } from '@playwright/test'
import MarkdownIt, { type Token } from 'markdown-it'

const MARKDOWN = new MarkdownIt({ html: false })

/** 与 web/src/host/markdown-text.tsx 的纯文本结果一致：按 token 顺序拼文字，块之间不加分隔。 */
function renderedPlainText(source: string): string {
  const out: string[] = []
  const walk = (tokens: readonly Token[]): void => {
    for (const token of tokens) {
      if (token.type === 'inline') {
        walk(token.children ?? [])
      } else if (token.type === 'text' || token.type === 'code_inline' || token.type === 'fence' || token.type === 'code_block') {
        out.push(token.content)
      } else if (token.type === 'softbreak') {
        out.push(' ')
      } else if (token.type === 'image') {
        out.push(token.content === '' ? '（图片）' : `（图片：${token.content}）`)
      } else if (token.type === 'html_block' || token.type === 'html_inline') {
        out.push(token.content)
      }
    }
  }
  walk(MARKDOWN.parse(source, {}))
  return out.join('')
}

async function openDesignWorkItem(page: Page): Promise<void> {
  // 884 的侧栏等于设计稿宽度，批注贴在正文旁（不是窄栏标记轨）。
  await page.goto('/?hb=0&demo=design&sidebar=884')
  await page.getByTestId('panel-tab-work-items').click()
  await page.getByTestId('work-item-row-W1').click()
  await expect(page.getByTestId('work-item-tab')).toBeVisible()
  await expect(page.getByTestId('annotated-document')).toBeVisible()
}

/** 阅读态正文的纯文本；去掉批注层插入的预览和图稿缩略图的装饰箭头。 */
async function readDocText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const doc = document.querySelector('[data-testid="annotated-doc"]')
    if (doc === null) throw new Error('没有正文')
    const clone = doc.cloneNode(true) as Element
    clone.querySelectorAll('.cwl-anno-ins-inline, .cwl-anno-ins-block, .cwl-md-artifact-preview, .cwl-anno-toolbar').forEach((el) => el.remove())
    return clone.textContent ?? ''
  })
}

/** 切到源码读出当前版本原文，再切回阅读态。 */
async function readSource(page: Page): Promise<string> {
  await page.getByTestId('work-item-mode-source').click()
  await expect(page.getByTestId('work-item-source')).toBeVisible()
  const lines = await page.locator('.cwl-work-item-source-line code').allTextContents()
  const source = lines.map((line) => (line === ' ' ? '' : line)).join('\n')
  await page.getByTestId('work-item-mode-read').click()
  await expect(page.getByTestId('annotated-document')).toBeVisible()
  return source
}

/** 阅读态正文 = 当前源码的渲染结果；比较前先抓正文，避免切换源码模式重新挂载。 */
async function expectDocMatchesSource(page: Page): Promise<void> {
  const text = await readDocText(page)
  const source = await readSource(page)
  expect(renderedPlainText(source)).toBe(text)
}

async function activateThread(page: Page): Promise<void> {
  const card = page.getByTestId('annotation-card-TH1')
  if (await card.getAttribute('data-active') !== 'true') await card.click()
  await expect(card).toHaveAttribute('data-active', 'true')
}

async function accept(page: Page, id: 'SG1' | 'SG2', revision: 'r15' | 'r16'): Promise<void> {
  await activateThread(page)
  await page.getByTestId(`suggestion-accept-${id}`).click()
  await expect(page.getByTestId('work-item-revision')).toHaveText(revision)
}

test('建议预览：先接受行内替换，整块预览保留且正文与源码一致', async ({ page }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await openDesignWorkItem(page)

  const block = page.getByTestId('suggestion-block-SG1')
  const inline = page.getByTestId('suggestion-inline-SG2')
  await expect(block).toHaveCount(1)
  await expect(inline).toHaveCount(1)
  await expect(block).toHaveText('Excel 打开中文 CSV 需要 BOM，否则会乱码。')
  await expect(inline).toHaveText('站内通知')

  await accept(page, 'SG2', 'r15')
  await expect(inline).toHaveCount(0)
  await expect(block).toHaveCount(1)
  await expect(block).toHaveText('Excel 打开中文 CSV 需要 BOM，否则会乱码。')
  await expectDocMatchesSource(page)

  await accept(page, 'SG1', 'r16')
  await expect(page.locator('.cwl-anno-ins-inline, .cwl-anno-ins-block')).toHaveCount(0)
  await expectDocMatchesSource(page)
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})

test('建议预览：先接受整块新增，行内预览保留且正文与源码一致', async ({ page }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await openDesignWorkItem(page)

  const block = page.getByTestId('suggestion-block-SG1')
  const inline = page.getByTestId('suggestion-inline-SG2')
  await expect(block).toHaveCount(1)
  await expect(inline).toHaveCount(1)
  await expect(block).toHaveText('Excel 打开中文 CSV 需要 BOM，否则会乱码。')
  await expect(inline).toHaveText('站内通知')

  await accept(page, 'SG1', 'r15')
  await expect(block).toHaveCount(0)
  await expect(inline).toHaveCount(1)
  await expect(inline).toHaveText('站内通知')
  await expectDocMatchesSource(page)

  await accept(page, 'SG2', 'r16')
  await expect(page.locator('.cwl-anno-ins-inline, .cwl-anno-ins-block')).toHaveCount(0)
  await expectDocMatchesSource(page)
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})
