/** npm run visual:ref —— 把 design/html 的设计稿画成 design/ref/<id>.png（只有设计稿变了才重跑）。 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HTML_DIR, REF_DIR, assertEnvironment, collectStyles, launch, openDesign, pickTargets, readPng } from './lib.mjs'

assertEnvironment()
if (!existsSync(join(HTML_DIR, 'Main.dc.html'))) throw new Error('缺少 design/html（不入库，见 design/README.md）。')
mkdirSync(REF_DIR, { recursive: true })
const browser = await launch()
for (const target of pickTargets(process.argv.slice(2))) {
  const { page, clip } = await openDesign(browser, target)
  const file = join(REF_DIR, `${target.id}.png`)
  await clip.screenshot({ path: file, animations: 'disabled' })
  writeFileSync(join(REF_DIR, `${target.id}.styles.json`), `${JSON.stringify(await collectStyles(clip), null, 1)}\n`)
  const { width, height } = readPng(file)
  console.log(`${target.id.padEnd(16)} ${width}×${height}`)
  await page.close()
}
await browser.close()
