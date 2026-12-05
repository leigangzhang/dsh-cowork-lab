#!/usr/bin/env node
/** 静态服务 web/dist（默认端口 4173，可用 PORT 覆盖）。e2e 与本地预览共用。 */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'web', 'dist')
const PORT = Number(process.env.PORT ?? 4173)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.map': 'application/json', '.css': 'text/css' }

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '')
  let file = join(ROOT, rel)
  if (!file.startsWith(ROOT)) {
    res.writeHead(403).end()
    return
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(ROOT, 'index.html')
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  createReadStream(file).pipe(res)
}).listen(PORT, '127.0.0.1', () => console.log(`serve: http://127.0.0.1:${PORT}`))
