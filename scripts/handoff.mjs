#!/usr/bin/env node
/**
 * 交接队列：docs/handoff/queue/*.md。说明见 docs/handoff/README.md。
 *
 *   node scripts/handoff.mjs list [--to claude|dsh] [--all]
 *   node scripts/handoff.mjs new --from claude --to dsh --kind task --title "…" --slug name [--phase P0]
 *   node scripts/handoff.mjs check
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const QUEUE = join(ROOT, 'docs', 'handoff', 'queue')
const PARTIES = ['claude', 'dsh']
const KINDS = ['task', 'question', 'protocol-gap', 'recon', 'review']
const STATUSES = ['open', 'claimed', 'blocked', 'delivered', 'accepted', 'cancelled']
const CLOSED = new Set(['accepted', 'cancelled'])
const REQUIRED = ['id', 'title', 'from', 'to', 'kind', 'phase', 'status', 'writeSet', 'accept', 'dependsOn', 'created']

function parseValue(raw) {
  const value = raw.replace(/\s+#.*$/, '').trim()
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim()
    return inner === '' ? [] : inner.split(',').map((item) => item.trim().replace(/^["']|["']$/g, ''))
  }
  return value.replace(/^["']|["']$/g, '')
}

function readTicket(file) {
  const text = readFileSync(join(QUEUE, file), 'utf8')
  const match = /^---\n([\s\S]*?)\n---/.exec(text)
  if (match === null) return { file, meta: null }
  const meta = {}
  for (const line of match[1].split('\n')) {
    const m = /^([A-Za-z]+):\s*(.*)$/.exec(line)
    if (m !== null) meta[m[1]] = parseValue(m[2])
  }
  return { file, meta }
}

function tickets() {
  if (!existsSync(QUEUE)) return []
  return readdirSync(QUEUE)
    .filter((f) => /^T-\d{4}.*\.md$/.test(f))
    .sort()
    .map(readTicket)
}

function args(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2)
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) out[key] = true
      else {
        out[key] = next
        i++
      }
    }
  }
  return out
}

function norm(p) {
  return p.replace(/^\.\//, '')
}
function overlaps(a, b) {
  const x = norm(a)
  const y = norm(b)
  return x === y || (x.endsWith('/') && y.startsWith(x)) || (y.endsWith('/') && x.startsWith(y))
}

function list(opts) {
  const rows = tickets().filter(({ meta }) => meta !== null)
  const me = opts.to
  const picked = rows.filter(({ meta }) => {
    if (opts.all === true) return true
    if (me === undefined) return !CLOSED.has(meta.status)
    return (
      (meta.to === me && ['open', 'claimed', 'blocked'].includes(meta.status)) ||
      (meta.from === me && meta.status === 'delivered')
    )
  })
  if (picked.length === 0) {
    console.log(me === undefined ? '队列为空。' : `${me} 没有待办。`)
    return
  }
  for (const { meta } of picked) {
    const action = me === undefined ? '' : meta.to === me ? '  ← 执行' : '  ← 验收'
    console.log(`${meta.id}  ${meta.status.padEnd(9)} ${meta.from}→${meta.to}  ${meta.kind.padEnd(12)} ${meta.phase}  ${meta.title}${action}`)
  }
}

function create(opts) {
  for (const key of ['from', 'to', 'kind', 'title', 'slug']) {
    if (typeof opts[key] !== 'string') throw new Error(`缺少 --${key}`)
  }
  if (!PARTIES.includes(opts.from) || !PARTIES.includes(opts.to) || (opts.from === opts.to && opts.from !== 'claude')) throw new Error('--from / --to 必须是 claude 与 dsh 之一；只有 claude 可以派给自己（P7 起）')
  if (!KINDS.includes(opts.kind)) throw new Error(`--kind 必须是 ${KINDS.join(' / ')}`)
  mkdirSync(QUEUE, { recursive: true })
  const max = tickets().reduce((n, { file }) => Math.max(n, Number(file.slice(2, 6))), 0)
  const id = `T-${String(max + 1).padStart(4, '0')}`
  const file = `${id}-${opts.slug}.md`
  const today = new Date().toISOString().slice(0, 10)
  writeFileSync(
    join(QUEUE, file),
    `---
id: ${id}
title: ${opts.title}
from: ${opts.from}
to: ${opts.to}
kind: ${opts.kind}
phase: ${opts.phase ?? 'P0'}
status: open
writeSet: []
accept: [npm run check]
dependsOn: []
created: ${today}
---

## 目标

## 约束

## 交付

## 评审
`,
  )
  console.log(`docs/handoff/queue/${file}`)
}

function check() {
  const problems = []
  const all = tickets()
  const ids = new Set()
  for (const { file, meta } of all) {
    if (meta === null) {
      problems.push(`${file}：缺少 front matter`)
      continue
    }
    for (const key of REQUIRED) if (meta[key] === undefined) problems.push(`${file}：缺少 ${key}`)
    if (!file.startsWith(`${meta.id}-`)) problems.push(`${file}：文件名与 id ${meta.id} 不一致`)
    if (ids.has(meta.id)) problems.push(`${file}：重复的 id ${meta.id}`)
    ids.add(meta.id)
    if (!PARTIES.includes(meta.from) || !PARTIES.includes(meta.to) || (meta.from === meta.to && meta.from !== 'claude')) problems.push(`${file}：from / to 不合法`)
    if (!KINDS.includes(meta.kind)) problems.push(`${file}：kind 不合法：${meta.kind}`)
    if (!STATUSES.includes(meta.status)) problems.push(`${file}：status 不合法：${meta.status}`)
    for (const key of ['writeSet', 'accept', 'dependsOn']) if (meta[key] !== undefined && !Array.isArray(meta[key])) problems.push(`${file}：${key} 必须是 [ … ] 列表`)
  }
  const live = all.filter(({ meta }) => meta !== null && !CLOSED.has(meta.status) && Array.isArray(meta.writeSet))
  for (const { file, meta } of live) {
    for (const dep of Array.isArray(meta.dependsOn) ? meta.dependsOn : []) if (!ids.has(dep)) problems.push(`${file}：依赖的 ${dep} 不存在`)
  }
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i].meta
      const b = live[j].meta
      const deps = [...a.dependsOn, ...b.dependsOn]
      if (deps.includes(a.id) || deps.includes(b.id)) continue
      const hit = a.writeSet.find((x) => b.writeSet.some((y) => overlaps(x, y)))
      if (hit !== undefined) problems.push(`${a.id} 与 ${b.id} 的 writeSet 重叠（${hit}）：加 dependsOn 让它们串行`)
    }
  }
  if (problems.length > 0) {
    for (const p of problems) console.error(`✗ ${p}`)
    process.exit(1)
  }
  console.log(`✓ ${all.length} 张工单，格式与写集合检查通过`)
}

const [command, ...rest] = process.argv.slice(2)
const opts = args(rest)
try {
  if (command === 'list' || command === undefined) list(opts)
  else if (command === 'new') create(opts)
  else if (command === 'check') check()
  else throw new Error(`未知命令：${command}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}
