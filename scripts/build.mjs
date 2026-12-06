#!/usr/bin/env node
/**
 * 构建原型前端：web/src/main.tsx → web/dist/app.js（ESM，按动态 import 拆包：Excalidraw、mermaid-to-excalidraw
 * 在 web/dist/chunks/ 里，打开画布或「转为画布」时才加载，P7），复制 web/index.html。
 * `--watch` 持续构建。esbuild 版本与 dsh-cowork 一致。
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'web', 'dist')
mkdirSync(OUT, { recursive: true })
copyFileSync(join(ROOT, 'web', 'index.html'), join(OUT, 'index.html'))

// Excalidraw 的字体按 EXCALIDRAW_ASSET_PATH 相对路径请求；复制到 dist 由本地服务提供，
// 不落到 esm.sh 的兜底地址（e2e 不允许外网请求）。
const EXCALIDRAW_FONTS = join(ROOT, 'node_modules', '@excalidraw', 'excalidraw', 'dist', 'prod', 'fonts')
const EXCALIDRAW_FONT_OUT = join(OUT, 'excalidraw-assets', 'fonts')
if (existsSync(EXCALIDRAW_FONTS)) {
  rmSync(EXCALIDRAW_FONT_OUT, { recursive: true, force: true })
  cpSync(EXCALIDRAW_FONTS, EXCALIDRAW_FONT_OUT, { recursive: true })
} else {
  console.warn('build: 未找到 @excalidraw/excalidraw 的字体目录，画布文字可能请求外网')
}

const options = {
  entryPoints: [join(ROOT, 'web', 'src', 'main.tsx')],
  outdir: OUT,
  entryNames: 'app',
  chunkNames: 'chunks/[name]-[hash]',
  splitting: true,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  charset: 'utf8',
  // Excalidraw 的 CSS 导出只有 development / production 两个条件，没有 default。
  conditions: ['production'],
  sourcemap: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  // React Flow 的结构样式（base.css）以文本引入，拼进样式表（web/src/panel/plan-dag-styles.ts）。
  loader: { '.css': 'text' },
  logLevel: 'warning',
}

// 拆包后旧 chunk 不会被覆盖，先清掉。
rmSync(join(OUT, 'chunks'), { recursive: true, force: true })

if (process.argv.includes('--watch')) {
  const context = await esbuild.context(options)
  await context.watch()
  console.log('build: watching web/src')
} else {
  await esbuild.build(options)
  console.log('build: web/dist/app.js')
}
