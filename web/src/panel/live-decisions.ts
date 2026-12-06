/**
 * ?demo=live&decisions=1 的决策记录种子（P7 第 8 项）：取本阶段真实的三个决定，覆盖三种状态。
 * 正文按 src/core/decision.ts 的骨架写；演示数据，迁回时丢弃。
 */
import type { DecisionClass } from '../../../src/protocol/index.ts'

export interface SeedDecision {
  readonly title: string
  readonly class: DecisionClass
  readonly proposed: string
  /** 落地或驳回后的正文；null 表示停在提案。 */
  readonly resolved: { readonly status: 'implemented' | 'rejected'; readonly body: string } | null
}

const MERGE_PROBLEM = '合并许可要接进 done → merge_ready → done，但真实合并要宿主的合并锁（R5）和 git 适配器，lab 里两者都没有，云端线程也碰不到宿主仓库。'
const MERGE_ALTERNATIVES = '**直接在 lab 里调 git。** 云端线程没有宿主仓库，测试会依赖本机状态，表格用例写不稳。\n\n**等迁回后再接。** 合并分支（冲突、修复、升级到收件箱）就没有用例和界面可验。'

const DARK_PROBLEM = '画布暗色目前靠整体反相，图片和品牌色也被反掉。设计稿要逐元素换色。'
const DARK_PROPOSAL = '查看态把每个元素的描边与填充换成暗色对应色，再交给 Excalidraw 渲染。'
const DARK_ALTERNATIVES = '**保持整体反相。** 图片被反色，但不会改动场景数据。\n\n**等 Excalidraw 提供渲染钩子。** 目前 0.18 没有，时间不定。'

const MIGRATE_PROBLEM = '协议与核心定稿后要原样迁回 dsh-cowork；一次性大 PR 评审不了，也难以回滚。'

export const SEED_DECISIONS: readonly SeedDecision[] = [
  {
    title: '合并许可走模拟的合并锁与 git',
    class: 'architecture',
    proposed: `# 提案：合并许可走模拟的合并锁与 git

状态：proposed
日期：2026-12-06
类别：architecture

## 问题

${MERGE_PROBLEM}

## 方案

新增端口 src/ports/merge-host.ts（acquire / release / merge），内存实现 MemoryMergeHost；核心 merge-flow.ts 按结果走 merged / locked / conflict / fix / escalated。

## 不变量影响

不改产品不变量：只加端口和一条流程，任务状态机不变。

## 考虑过的替代方案

${MERGE_ALTERNATIVES}

## 验收标准

- [A1] 五种结果各有表格用例 — \`tests/rules/merge-flow.test.ts\`
- [A2] ?merge=1 的活动流出现「合并」 — \`e2e/activity.spec.ts\`

## 风险

真实合并锁的语义（超时、抢占）可能与模拟不同；迁回接 R5 时重看。
`,
    resolved: {
      status: 'implemented',
      body: `# 决定：合并许可走模拟的合并锁与 git

状态：implemented
日期：2026-12-06
类别：architecture

## 问题

${MERGE_PROBLEM}

## 决定

src/ports/merge-host.ts 定义 MergeHost；src/adapters/memory 的 MemoryMergeHost 模拟锁与提交；src/core/merge-flow.ts 的 createMergeFlow 把 merge_ready 推到 done，冲突与修复回到 blocked，高风险进收件箱。

## 不变量影响

不改产品不变量：只加端口和一条流程，任务状态机不变。

## 考虑过的替代方案

${MERGE_ALTERNATIVES}

## 后果

lab 能验合并的全部分支；真实合并迁回 dsh-cowork 时再接 R5，届时如锁语义不同要新写一条记录。

## 测试

- [A1] 五种结果各有表格用例 — \`tests/rules/merge-flow.test.ts\`
- [A2] ?merge=1 的活动流出现「合并」 — \`e2e/activity.spec.ts\`
`,
    },
  },
  {
    title: '画布暗色逐元素换色',
    class: 'feature',
    proposed: `# 提案：画布暗色逐元素换色

状态：proposed
日期：2026-12-06
类别：feature

## 问题

${DARK_PROBLEM}

## 方案

${DARK_PROPOSAL}

## 不变量影响

不改产品不变量。

## 考虑过的替代方案

${DARK_ALTERNATIVES}

## 验收标准

- [A1] 暗色画布截图里图片不反色 — \`e2e/canvas.spec.ts\`

## 风险

换过色的元素可能被保存回场景。
`,
    resolved: {
      status: 'rejected',
      body: `# 驳回：画布暗色逐元素换色

## 问题

${DARK_PROBLEM}

## 方案

${DARK_PROPOSAL}

## 考虑过的替代方案

${DARK_ALTERNATIVES}

## 驳回理由

Excalidraw 没有只作用于渲染的钩子：换过色的元素会随 onChange 存回场景，用户的原色就丢了。这次驳回排除了「改场景数据来换色」的做法；Excalidraw 提供渲染期换色或我们能隔离保存路径时可以再提。
`,
    },
  },
  {
    title: '迁回 dsh-cowork 拆成三个 PR',
    class: 'process',
    proposed: `# 提案：迁回 dsh-cowork 拆成三个 PR

状态：proposed
日期：2026-12-06
类别：process

## 问题

${MIGRATE_PROBLEM}

## 方案

按「协议与核心 → 宿主适配器 → 界面挂载」拆三个 PR，每个附 lab 的 e2e 与截图对比结果；顺带处理 KI-49（工具数）。

## 不变量影响

不改产品不变量：只是交付顺序。

## 考虑过的替代方案

**一个大 PR。** 评审不了，出问题只能整体回滚。

**按功能拆。** 每个 PR 都要同时动协议、适配器和界面，依赖交错。

## 验收标准

- [A1] 每个 PR 单独过 dsh-cowork 的检查 — \`npm run check\`

## 风险

迁回暂缓（用户 2026-12-06 定），开工时要按当时的 dsh-cowork 重看。
`,
    resolved: null,
  },
]
