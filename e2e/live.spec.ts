/**
 * P2 浏览器内存核心（T-0020）：?demo=live。
 * 收件箱来自本地投影：种子场景里 T1 受阻、T3 疑似停滞；两项分别走模拟 resolve 路由后由
 * inbox.item_resolved 事件移除。不做截图基线（统一收件箱的基线由 Claude 提供）。
 */
import { expect, test } from '@playwright/test'

test('live：收件箱由本地投影生成，种子场景有受阻与疑似停滞', async ({ page }) => {
  await page.goto('/?hb=0&demo=live')
  await expect(page.getByTestId('stream-connected')).toHaveText('已连接')
  await page.getByTestId('panel-tab-topics').click()
  await expect(page.getByTestId('topics-inbox-card-I1')).toContainText('受阻')
  await expect(page.getByTestId('topics-inbox-card-I2')).toContainText('疑似停滞')

  // hello 的 seq 就是快照 seq（协议第 6 节：先拉快照再续传），此时还没有后续事件。
  const helloSeq = await page.getByTestId('stream-connected').getAttribute('data-seq')
  const projectionSeq = await page.getByTestId('cowork-panel').getAttribute('data-projection-seq')
  expect(Number(helloSeq)).toBeGreaterThan(0)
  expect(projectionSeq).toBe(helloSeq)
})

test('live：回复受阻后条目由投影事件移除', async ({ page }) => {
  await page.goto('/?hb=0&demo=live')
  await page.getByTestId('panel-tab-topics').click()
  await page.getByTestId('topics-inbox-note-I1').fill('收件箱标题带上计划名')
  await page.getByTestId('topics-inbox-action-I1-answer').click()
  await expect(page.getByTestId('topics-inbox-card-I1')).toHaveCount(0)

  // 切走再回来会让 Inbox 重新挂载：条目仍然不在，说明移除来自投影而不是组件本地状态。
  await page.getByTestId('panel-tab-plan').click()
  await page.getByTestId('panel-tab-topics').click()
  await expect(page.getByTestId('topics-inbox-card-I1')).toHaveCount(0)
  await expect(page.getByTestId('topics-inbox-card-I2')).toBeVisible()
})

test('live：疑似停滞选重新派发后条目由投影事件移除', async ({ page }) => {
  await page.goto('/?hb=0&demo=live')
  await page.getByTestId('panel-tab-topics').click()
  await page.getByTestId('topics-inbox-action-I2-requeue').click()
  await expect(page.getByTestId('topics-inbox-card-I2')).toHaveCount(0)
})
