/**
 * npm run visual:diff [-- --only plan-list,inbox] [--check]
 * 应用（web/dist，自起服务）对 design/ref 做像素对比，结果写 visual/out/：
 *   <id>.app.png、<id>.diff.png、<id>.compare.png（设计 | 应用 | 差异）、report.md、report.json
 * --check：有目标没过就退出码 1。
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { LIMITS, VIEWS } from './targets.mjs'
import { OUT_DIR, ROOT, collectStyles, compare, diffRefDir, launch, newPage, pickTargets, readPng, settle, sideBySide } from './lib.mjs'

const REF_DIR = diffRefDir()
console.log(`参考图：${REF_DIR}`)
const argv = process.argv.slice(2)
const targets = pickTargets(argv)
// 专用端口，不与 npm run dev / e2e 的 4173 相撞，也就不会误测别处的旧构建。
const PORT = process.env.VISUAL_PORT ?? '4199'
const BASE = `http://127.0.0.1:${PORT}`
rmSync(OUT_DIR, { recursive: true, force: true })
mkdirSync(OUT_DIR, { recursive: true })

const server = spawn(process.execPath, [join(ROOT, 'scripts', 'serve.mjs')], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] })
await new Promise((ok, fail) => {
  server.stdout.once('data', ok)
  server.once('exit', (code) => fail(new Error(`服务没起来（端口 ${PORT}，退出码 ${code}）`)))
})

async function shoot(browser, target, ref) {
  const page = await newPage(browser, ref.width, ref.height)
  try {
    await page.goto(`${BASE}/?${target.query}`)
    await page.addStyleTag({ content: VIEWS[target.view] })
    for (const id of target.steps ?? []) await page.getByTestId(id).click({ timeout: 10_000 })
    if (target.wait !== undefined) await page.getByTestId(target.wait).waitFor({ timeout: 10_000 })
    await settle(page)
    const file = join(OUT_DIR, `${target.id}.app.png`)
    await page.screenshot({ path: file, animations: 'disabled' })
    const dialog = page.getByTestId('run-params-dialog')
    const root = await dialog.count() > 0 ? dialog : page.locator('#root')
    return { png: readPng(file), styles: await collectStyles(root) }
  } finally {
    await page.close()
  }
}

/** 应用里用了、设计稿这一页没有的样式值。 */
function extras(ref, app) {
  return Object.fromEntries(Object.keys(app).map((key) => [key, Object.keys(app[key]).filter((value) => !(value in ref[key]))]))
}

const results = []
const browser = await launch()
try {
  for (const target of targets) {
    const limits = target.limits ?? LIMITS
    const ref = readPng(join(REF_DIR, `${target.id}.png`))
    const entry = { id: target.id, title: target.title, size: `${ref.width}×${ref.height}`, limits }
    try {
      const { png, styles } = await shoot(browser, target, ref)
      const { diff, image, content } = compare(ref, png)
      writeFileSync(join(OUT_DIR, `${target.id}.diff.png`), PNG.sync.write(diff))
      writeFileSync(join(OUT_DIR, `${target.id}.compare.png`), PNG.sync.write(sideBySide(ref, png, diff)))
      const refStyles = JSON.parse(readFileSync(join(REF_DIR, `${target.id}.styles.json`), 'utf8'))
      Object.assign(entry, { image, content, pass: image <= limits.image && content <= limits.content, extra: extras(refStyles, styles) })
      console.log(`${entry.pass ? '✓' : '✗'} ${target.id.padEnd(16)} 全图 ${image.toFixed(2)}%  内容 ${content.toFixed(1)}%`)
    } catch (error) {
      Object.assign(entry, { pass: false, error: String(error).split('\n')[0] })
      console.log(`✗ ${target.id.padEnd(16)} 截图失败：${entry.error}`)
    }
    results.push(entry)
  }
} finally {
  await browser.close()
  server.kill()
}

const list = (values) => (values.length === 0 ? '—' : values.map((v) => `\`${v}\``).join(' '))
const report = [
  '# 视觉对比报告', '',
  `通过 ${results.filter((r) => r.pass).length} / ${results.length}`, '',
  '| 页面 | 尺寸 | 全图差异 | 内容差异 | 阈值（全图 / 内容） | 结果 |', '|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.title} \`${r.id}\` | ${r.size} | ${r.error === undefined ? `${r.image.toFixed(2)}%` : '—'} | ${r.error === undefined ? `${r.content.toFixed(1)}%` : '—'} | ${r.limits.image}% / ${r.limits.content}% | ${r.pass ? '通过' : r.error ?? '未通过'} |`),
  '', '## 应用里有、设计稿这一页没有的样式值', '',
  '| 页面 | 字号 | 字重 | 文字色 | 底色 | 圆角 |', '|---|---|---|---|---|---|',
  ...results.filter((r) => r.extra !== undefined).map((r) => `| \`${r.id}\` | ${list(r.extra.fontSize)} | ${list(r.extra.fontWeight)} | ${list(r.extra.color)} | ${list(r.extra.background)} | ${list(r.extra.radius)} |`), '',
].join('\n')
writeFileSync(join(OUT_DIR, 'report.md'), report)
writeFileSync(join(OUT_DIR, 'report.json'), `${JSON.stringify(results, null, 2)}\n`)
console.log(`报告：visual/out/report.md`)
if (argv.includes('--check') && results.some((r) => !r.pass)) process.exitCode = 1
