/**
 * 权限审批（协议 1.10.0）：kind = approval 的条目在收件箱里给「允许一次 / 拒绝 / 打开会话」。
 * 允许一次与拒绝都走 POST /inbox/:itemId/resolve（演示里是 live.resolveInbox → inbox-resolve.ts），
 * 宿主说请求已不在挂起中（approval_gone）时条目保持打开，并在列表上方显示提示。
 */
import { expect, test } from '@playwright/test'

test('权限审批：允许一次交给宿主，条目进已处理并显示选择', async ({ page }) => {
  await page.goto('/?hb=0&demo=design')
  await page.getByTestId('inbox-row-I-approval').click()
  await expect(page.getByTestId('inbox-body-I-approval')).toContainText('danger-full-access')
  await expect(page.getByTestId('inbox-approval-I-approval')).toContainText('bash')
  await page.getByTestId('inbox-action-I-approval-allow_once').click()
  await expect(page.getByTestId('inbox-item-I-approval')).toHaveCount(0)
  await expect(page.getByTestId('inbox-resolved')).toHaveText('已处理 1 项')
  await page.getByTestId('inbox-tab-done').click()
  await expect(page.getByTestId('inbox-row-resolution-I-approval')).toHaveText('已处理：允许一次')
  await page.getByTestId('inbox-row-I-approval').click()
  await expect(page.getByTestId('inbox-resolution-I-approval')).toHaveText('已处理：允许一次')
})

test('权限审批：拒绝交给宿主，已处理里记下拒绝', async ({ page }) => {
  await page.goto('/?hb=0&demo=design')
  await page.getByTestId('inbox-row-I-approval').click()
  await page.getByTestId('inbox-action-I-approval-reject').click()
  await expect(page.getByTestId('inbox-item-I-approval')).toHaveCount(0)
  await page.getByTestId('inbox-tab-done').click()
  await expect(page.getByTestId('inbox-row-resolution-I-approval')).toHaveText('已处理：拒绝')
  await page.getByTestId('inbox-row-I-approval').click()
  await expect(page.getByTestId('inbox-resolution-I-approval')).toHaveText('已处理：拒绝')
})

test('审批请求已不在挂起中：条目留在列表并显示提示', async ({ page }) => {
  await page.goto('/?hb=0&demo=design&approvalGone=1')
  await page.getByTestId('inbox-row-I-approval').click()
  await page.getByTestId('inbox-action-I-approval-allow_once').click()
  await expect(page.getByTestId('inbox-error')).toHaveText('审批请求已不在挂起中，请打开会话重新发起。')
  await expect(page.getByTestId('inbox-item-I-approval')).toHaveCount(1)
  await expect(page.getByTestId('inbox-body-I-approval')).toBeVisible()
})
