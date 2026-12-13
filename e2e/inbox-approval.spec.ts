/**
 * 权限审批（协议 1.10.0）：kind = approval 的条目在收件箱里给「允许一次 / 拒绝 / 打开会话」。
 * 允许一次与拒绝都走 POST /inbox/:itemId/resolve（演示里是 live.resolveInbox → inbox-resolve.ts），
 * 宿主说请求已不在挂起中（approval_gone）时条目保持打开，并在列表上方显示提示。
 */
import { expect, test, type Page } from '@playwright/test'

async function openInbox(page: Page, query = ''): Promise<void> {
  await page.goto(`/?hb=0&demo=design${query}`)
  await page.getByTestId('panel-tab-topics').click()
}

test('权限审批：允许一次交给宿主，卡片换成处理结果', async ({ page }) => {
  await openInbox(page)
  await expect(page.getByTestId('topics-inbox-approval-I-approval')).not.toBeEmpty()
  await page.getByTestId('topics-inbox-action-I-approval-allow_once').click()
  await expect(page.getByTestId('topics-inbox-card-I-approval')).toHaveCount(0)
  await expect(page.getByTestId('topics-inbox-resolution-I-approval')).toContainText('允许一次')
})

test('权限审批：拒绝交给宿主，处理结果记下拒绝', async ({ page }) => {
  await openInbox(page)
  await page.getByTestId('topics-inbox-action-I-approval-reject').click()
  await expect(page.getByTestId('topics-inbox-card-I-approval')).toHaveCount(0)
  await expect(page.getByTestId('topics-inbox-resolution-I-approval')).toContainText('拒绝')
})

test('审批请求已不在挂起中：卡片留着并显示提示', async ({ page }) => {
  await openInbox(page, '&approvalGone=1')
  await page.getByTestId('topics-inbox-action-I-approval-allow_once').click()
  await expect(page.getByTestId('topics-inbox-error')).toHaveText('审批请求已不在挂起中，请打开会话重新发起。')
  await expect(page.getByTestId('topics-inbox-card-I-approval')).toBeVisible()
})
