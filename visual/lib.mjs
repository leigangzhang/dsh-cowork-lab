/** 视觉对比公用：固定的截图环境、像素对比、样式审计。 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { TARGETS } from './targets.mjs'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
/** 参考图（验收用，macOS 生成，npm run shots -- pull 取回）；本机参考图（开发用，不入库，visual:ref -- --local 生成）。 */
export const REF_DIR = join(ROOT, 'design', 'ref')
export const LOCAL_REF_DIR = join(ROOT, 'design', 'ref-local')
export const HTML_DIR = join(ROOT, 'design', 'html')
export const OUT_DIR = join(ROOT, 'visual', 'out')
/** 与 web/src/styles.ts 的 body 字体一致：字体由宿主决定，设计稿也换成它再截，避免对比里全是字形差异。 */
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "WenQuanYi Zen Hei", sans-serif'
const STILL = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'

/** 本机有自己生成的参考图就用它（字体渲染与应用截图一致）；否则用 shots 取回的那套，那只在 macOS 上有意义。 */
export function diffRefDir() {
  if (existsSync(LOCAL_REF_DIR)) return LOCAL_REF_DIR
  if (process.platform !== 'darwin') throw new Error('design/ref 的参考图是 macOS 生成的。先跑 npm run visual:ref -- --local 生成本机参考图。')
  return REF_DIR
}

export function pickTargets(argv) {
  const only = argv.flatMap((arg, i) => (arg === '--only' ? (argv[i + 1] ?? '').split(',') : []))
  const unknown = only.filter((id) => !TARGETS.some((t) => t.id === id))
  if (unknown.length > 0) throw new Error(`没有这些目标：${unknown.join(', ')}。可用：${TARGETS.map((t) => t.id).join(', ')}`)
  return only.length === 0 ? TARGETS : TARGETS.filter((t) => only.includes(t.id))
}

export async function launch() {
  const executablePath = process.env.PW_CHROMIUM_PATH
  return chromium.launch(executablePath === undefined ? {} : { executablePath })
}

export function newPage(browser, width, height) {
  return browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: 'light', locale: 'zh-CN', timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce' })
}

export async function settle(page) {
  await page.addStyleTag({ content: STILL })
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(0, 0)
  await page.waitForTimeout(400)
}

/** 打开设计稿画板，返回要截的元素。脚本与外网一律拦掉：版面是静态的，字体用系统字体。 */
export async function openDesign(browser, target) {
  const page = await newPage(browser, 1440, 1440)
  await page.route('**/*', (route) => route.abort())
  const html = readFileSync(join(HTML_DIR, `${target.board}.dc.html`), 'utf8')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/\{\{(md|mkd)\}\}/g, 'none')
    .replace(/font-family:Roboto,[^;"]*/g, `font-family:${FONT.replaceAll('"', "'")}`)
  await page.setContent(html, { waitUntil: 'domcontentloaded' })
  await page.evaluate(({ hide, notes }) => {
    for (const selector of hide) for (const el of document.querySelectorAll(selector)) el.style.display = 'none'
    for (const note of notes) {
      const hit = [...document.querySelectorAll('x-dc *')].filter((el) => (el.textContent ?? '').includes(note)).at(-1)
      if (hit === undefined) throw new Error(`设计稿里找不到说明文字：${note}`)
      hit.style.visibility = 'hidden'
    }
  }, { hide: target.hide ?? [], notes: target.notes ?? [] })
  await page.addStyleTag({ content: 'section{border-radius:0!important}' })
  await settle(page)
  const clip = page.locator(target.clip ?? 'x-dc > div').first()
  return { page, clip }
}

export function readPng(file) {
  return PNG.sync.read(readFileSync(file))
}

/** 两张同尺寸图的差异：百分比 + 差异图。 */
export function compare(ref, app) {
  if (ref.width !== app.width || ref.height !== app.height) throw new Error(`尺寸不同：设计 ${ref.width}×${ref.height}，应用 ${app.width}×${app.height}`)
  const { width, height } = ref
  const diff = new PNG({ width, height })
  const pixels = pixelmatch(ref.data, app.data, diff.data, width, height, { threshold: 0.02, includeAA: false, alpha: 0.3 })
  // 细节像素 = 与左边或上边相邻像素有明显反差的位置（文字、边线、图形边缘），两张图取并集。
  // 留白和大块底色不进分母，所以空白页不会因为留白多而显得「很像」。
  const edge = (png, x, y) => {
    const at = (y * width + x) * 4
    const far = (other) => [0, 1, 2].some((c) => Math.abs(png.data[at + c] - png.data[other + c]) > 20)
    return (x > 0 && far(at - 4)) || (y > 0 && far(at - width * 4))
  }
  const mask = new PNG({ width, height })
  pixelmatch(ref.data, app.data, mask.data, width, height, { threshold: 0.02, includeAA: false, diffMask: true })
  let detail = 0
  let wrong = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!edge(ref, x, y) && !edge(app, x, y)) continue
    detail++
    if (mask.data[(y * width + x) * 4 + 3] !== 0) wrong++
  }
  return { diff, pixels, image: (pixels / (width * height)) * 100, content: (wrong / Math.max(1, detail)) * 100 }
}

/** 三联图：设计 | 应用 | 差异。 */
export function sideBySide(...images) {
  const gap = 16
  const width = images.reduce((w, i) => w + i.width, 0) + gap * (images.length - 1)
  const height = Math.max(...images.map((i) => i.height))
  const out = new PNG({ width, height })
  out.data.fill(128)
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255
  let x = 0
  for (const image of images) {
    PNG.bitblt(image, out, 0, 0, image.width, image.height, x, 0)
    x += image.width + gap
  }
  return out
}

/** 样式审计：元素内可见节点用到的字号、字重、颜色、圆角。与数据内容无关，设计稿和应用各采一份再比。 */
export function collectStyles(locator) {
  return locator.evaluate((root) => {
    const sets = { fontSize: {}, fontWeight: {}, color: {}, background: {}, radius: {} }
    const hex = (value) => {
      // color-mix 的计算值是 color(srgb …)，通道 0–1。
      const srgb = value.startsWith('color(srgb')
      const m = value.replace('color(srgb', '').match(/[\d.]+/g)
      if (m === null || (m.length > 3 && Number(m[3]) === 0)) return null
      const rgb = m.slice(0, 3).map((n) => Math.round(Number(n) * (srgb ? 255 : 1)).toString(16).padStart(2, '0')).join('')
      return `#${rgb}${m.length > 3 && Number(m[3]) < 1 ? `@${m[3]}` : ''}`
    }
    const add = (name, value) => { if (value !== null) sets[name][value] = (sets[name][value] ?? 0) + 1 }
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !el.checkVisibility({ visibilityProperty: true })) continue
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      const s = getComputedStyle(el)
      if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== '')) {
        add('fontSize', s.fontSize); add('fontWeight', s.fontWeight); add('color', hex(s.color))
      }
      add('background', hex(s.backgroundColor))
      if (s.borderRadius !== '0px') add('radius', s.borderRadius)
    }
    return sets
  })
}
