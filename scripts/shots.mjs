/**
 * 截图与参考图不入 git，在两台 Mac 之间用 ssh + rsync 传。中心在 Mac mini 的仓库目录 .baselines/（不入库）：
 *   .baselines/<名字>/            一套图；名字默认是当前分支（/ 换成 __），main 是已验收的那套
 *   .baselines/archive/*.tgz      每次验收前的旧 main，代替 git 里的历史
 *
 *   npm run shots -- pull [名字]     中心 → 本机（默认 main）：e2e 基线、设计参考图、文档配图
 *   npm run shots -- push [名字]     本机 → 中心（默认当前分支）：e2e 基线、visual/out 的对比图
 *   npm run shots -- accept <名字>   只在 Mac mini：把这套 e2e 基线定为 main，旧的打包进 archive
 *   npm run shots -- list            中心有哪几套
 *
 * 别的机器经 ssh 主机别名 mac-mini 访问中心；换地方用 SHOTS_HUB=<主机>:<目录>（或本机目录）。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { hostname } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const IS_HUB = /^mac-mini/i.test(hostname())
const HUB = process.env.SHOTS_HUB ?? (IS_HUB ? join(ROOT, '.baselines') : 'mac-mini:Workspace/dsh-cowork-lab/.baselines')
const REMOTE = /^([\w.-]+):(.+)$/.exec(HUB)
const HUB_DIR = REMOTE ? REMOTE[2] : HUB

const E2E = 'e2e/__screenshots__'
const OUT = 'visual/out'
/** 只从中心往外发、由 Claude 维护的图。 */
const READONLY_DIRS = ['design/ref', 'docs']
const PNG_ONLY = ['--include=*/', '--include=*.png', '--exclude=*', '--prune-empty-dirs']
const E2E_ONLY = ['--include=*/', '--include=*-darwin.png', '--exclude=*', '--prune-empty-dirs']

const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' })
const onHub = (script) => (REMOTE ? run('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', REMOTE[1], script]) : run('sh', ['-c', script]))
const quote = (text) => `'${text.replaceAll("'", `'\\''`)}'`
const hub = (name, dir) => `${HUB}/${name}/${dir}/`
const copy = (from, to, args) => run('rsync', ['-a', ...args, from, to])

function setName(raw) {
  const name = raw.replaceAll('/', '__')
  if (!/^\w[\w.-]*$/.test(name) || name === 'archive' || name === 'backup') throw new Error(`名字不合法：${raw}`)
  return name
}
const hubHas = (name, dir) => onHub(`test -d ${quote(`${HUB_DIR}/${name}/${dir}`)} && echo yes || echo no`).trim() === 'yes'

function pull(name) {
  if (!hubHas(name, E2E)) throw new Error(`中心没有「${name}」这套图。npm run shots -- list 看有哪些。`)
  mkdirSync(join(ROOT, E2E), { recursive: true })
  copy(hub(name, E2E), join(ROOT, E2E) + '/', E2E_ONLY)
  for (const dir of READONLY_DIRS) {
    if (!hubHas('main', dir)) continue
    mkdirSync(join(ROOT, dir), { recursive: true })
    copy(hub('main', dir), join(ROOT, dir) + '/', PNG_ONLY)
  }
  console.log(`已取回：${name}`)
}

function push(name) {
  if (name === 'main' && !IS_HUB) throw new Error('main 只由 Claude 在 Mac mini 上用 accept 更新。推到分支名下。')
  const dirs = [[E2E, E2E_ONLY], [OUT, PNG_ONLY]].concat(name === 'main' ? READONLY_DIRS.map((dir) => [dir, PNG_ONLY]) : [])
  for (const [dir, filter] of dirs) {
    const local = join(ROOT, dir)
    if (!existsSync(local)) continue
    onHub(`mkdir -p ${quote(`${HUB_DIR}/${name}/${dir}`)}`)
    // --delete 只清中心这一套里本机已经没有的图
    copy(local + '/', hub(name, dir), [...filter, '--delete'])
  }
  console.log(`已送到中心：${name}`)
}

function accept(name) {
  if (REMOTE) throw new Error('accept 只在 Mac mini 上跑。')
  if (name === 'main' || !hubHas(name, E2E)) throw new Error(`中心没有可验收的「${name}」。`)
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  mkdirSync(join(HUB, 'archive'), { recursive: true })
  if (hubHas('main', E2E)) run('tar', ['-czf', join(HUB, 'archive', `main-${stamp}.tgz`), '-C', join(HUB, 'main'), E2E])
  mkdirSync(join(HUB, 'main', E2E), { recursive: true })
  copy(hub(name, E2E), hub('main', E2E), [...E2E_ONLY, '--delete'])
  console.log(`main 已换成「${name}」，旧的在 .baselines/archive/main-${stamp}.tgz`)
}

const [command, arg] = process.argv.slice(2)
try {
  if (command === 'pull') pull(setName(arg ?? 'main'))
  else if (command === 'push') push(setName(arg ?? run('git', ['branch', '--show-current']).trim()))
  else if (command === 'accept' && arg !== undefined) accept(setName(arg))
  else if (command === 'list') console.log(onHub(`ls -1 ${quote(HUB_DIR)}`).trim())
  else throw new Error('用法：npm run shots -- pull [名字] | push [名字] | accept <名字> | list')
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
