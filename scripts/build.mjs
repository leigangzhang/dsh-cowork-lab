#!/usr/bin/env node
/**
 * 构建原型前端：web/src/main.tsx → web/dist/app.js，复制 web/index.html。
 * `--watch` 持续构建。esbuild 版本与 dsh-cowork 一致。
 */
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'web', 'dist')
mkdirSync(OUT, { recursive: true })
copyFileSync(join(ROOT, 'web', 'index.html'), join(OUT, 'index.html'))

const options = {
  entryPoints: [join(ROOT, 'web', 'src', 'main.tsx')],
  outfile: join(OUT, 'app.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  charset: 'utf8',
  sourcemap: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  // React Flow 的结构样式（base.css）以文本引入，拼进样式表（web/src/panel/plan-dag-styles.ts）。
  loader: { '.css': 'text' },
  logLevel: 'warning',
}

if (process.argv.includes('--watch')) {
  const context = await esbuild.context(options)
  await context.watch()
  console.log('build: watching web/src')
} else {
  await esbuild.build(options)
  console.log('build: web/dist/app.js')
}
