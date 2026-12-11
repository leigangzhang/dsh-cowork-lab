/**
 * npm run visual:ref —— 把 design/html 的设计稿画成 design/ref/<id>.png（只有 Claude 跑，设计稿变了才重跑）。
 * npm run visual:ref -- --local —— 画到 design/ref-local/，给别的电脑开发时用，不入库。
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HTML_DIR, LOCAL_REF_DIR, REF_DIR, collectStyles, launch, openDesign, pickTargets, readPng } from './lib.mjs'

const local = process.argv.includes('--local')
if (!local && process.platform !== 'darwin') throw new Error('入库的参考图只在 macOS 上生成；这台电脑请加 --local。')
const dir = local ? LOCAL_REF_DIR : REF_DIR
if (!existsSync(join(HTML_DIR, 'Main.dc.html'))) throw new Error('缺少 design/html（不入库，见 design/README.md）。')
mkdirSync(dir, { recursive: true })
const browser = await launch()
for (const target of pickTargets(process.argv.slice(2))) {
  const { page, clip } = await openDesign(browser, target)
  const file = join(dir, `${target.id}.png`)
  await clip.screenshot({ path: file, animations: 'disabled' })
  writeFileSync(join(dir, `${target.id}.styles.json`), `${JSON.stringify(await collectStyles(clip), null, 1)}\n`)
  const { width, height } = readPng(file)
  console.log(`${target.id.padEnd(16)} ${width}×${height}`)
  await page.close()
}
await browser.close()
