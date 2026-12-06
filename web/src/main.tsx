/** 原型入口：装好宿主模拟，注册 Cowork 右侧栏标签，挂载宿主壳。 */
import { createRoot } from 'react-dom/client'
import { CoworkPanel } from './panel/cowork-panel.tsx'
import { HostShell } from './host/shell.tsx'
import { Gallery } from './gallery/gallery.tsx'
import { BlockEditorDemo } from './lab/block-editor-demo.tsx'
import {
  registerWorkItemTabFactory,
  SimulatedEventStream,
  readHostContext,
  sidebarRightTabs,
  workItemTabId,
} from './host/host-sim.ts'
import { WorkItemTabHost } from './host/work-item-tab-view.tsx'
import { LAB_STYLESHEET } from './styles.ts'
import { P1_DEMO } from './panel/demo.ts'
import { P2_DEMO } from './panel/demo-p2.ts'
import { createLiveCore } from './panel/live.ts'

const host = readHostContext(window.location.search)
if (host.theme === 'dark') document.body.setAttribute('data-ds-dark-theme', '')

const style = document.createElement('style')
style.textContent = LAB_STYLESHEET
document.head.appendChild(style)

const stream = new SimulatedEventStream(host.heartbeatMs)
const params = new URLSearchParams(window.location.search)
const demoParam = params.get('demo')
const demo = demoParam === 'p1' ? P1_DEMO : demoParam === 'p2' ? P2_DEMO : null
const mainParam = params.get('main')
// T-0044：无 demo 或显式 ?main= 才启用新的左侧主区；其他演示保留旧的占位，截图基线不变。
const showMainArea = mainParam !== null || demoParam === null
const live = demoParam === 'live'
  ? createLiveCore(stream, {
    demoPatch: params.get('patch') === '1',
    studio: mainParam === 'cowork',
  })
  : null
if (live !== null) {
  // 计划列表只拿到任务，不知道 live 核心；工作项标签的渲染在这里注入。
  registerWorkItemTabFactory((workItemId, title) => ({
    id: workItemTabId(workItemId),
    title,
    render: () => <WorkItemTabHost live={live} stream={stream} workItemId={workItemId} />,
  }))
}
sidebarRightTabs.register({
  id: 'cowork',
  title: 'Cowork',
  render: (context) => <CoworkPanel context={context} stream={stream} demo={demo} live={live} />,
})

const container = document.getElementById('root')
if (container === null) throw new Error('缺少 #root')
const view = new URLSearchParams(window.location.search).get('view')
if (view === 'gallery') {
  createRoot(container).render(<Gallery />)
} else if (view === 'block-editor') {
  createRoot(container).render(<BlockEditorDemo />)
} else {
  createRoot(container).render(
    <HostShell context={host} live={live} stream={stream} showMainArea={showMainArea} />,
  )
  if (live === null) {
    stream.open()
  } else {
    // 先跑完种子场景，再按当时的快照 seq 开流；面板收到 hello 后拉快照、续传后续事件。
    void live.start().then(
      (seq) => stream.open(seq),
      async (error: unknown) => {
        console.error('live 种子失败', error)
        stream.open(await live.headSeq())
      },
    )
  }
}
