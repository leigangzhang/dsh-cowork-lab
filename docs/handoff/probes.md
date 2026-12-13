# 宿主探针 P1–P6（V0.7 L0）

- 日期：2026-12-12
- 目的：回答 dsh-cowork V0.7 计划 L0 的 P1–P6，供 L7、L10、L11、L12 使用
- 方式：只读静态读码。没有在 `deepseek-harness` 里构建、测试或运行脚本，没有启动或重启宿主，没有改宿主或 dsh-cowork 的任何文件，没有改宿主配置；没有读取凭据、DSH profile、`.env` 或会话日志
- 版本：
  - 宿主源码 `/Users/ray/Workspace/deepseek-harness` @ `ddac96760b`，tag `dsh-v0.2.2-rc.2`，package `0.2.2-rc.2`
  - 本机桌面 `/Applications/DSH Desktop 2.app` 2.0.18，内置 `@deepseek-ai/dsh` `0.2.1-rc.2`（dsh-cowork 支持下限）
  - 插件仓库 `/Users/ray/Workspace/dsh-cowork` @ `origin/main` `6395959`（V0.6 T2/T6 已合并）
  - lab 当前 worktree `826fdc8`
- 路径约定：`宿主 packages/...` 指 `deepseek-harness`；`dsh-cowork src/...` 指插件仓库；`lab web/...` 指本仓库

## 1. 总表

| 编号 | 结论 | 影响步骤 | 替代落点 |
|---|---|---|---|
| P1 | **不通过**（没有全局主区的 Chat / Cowork 标签槽）。主面板槽与侧栏入口可用，能承载工作室 | L12 | 全局主面板 `main` + `sidebar.panellist`；或会话级 `conversation.view`（有代价） |
| P2 | **不通过**（ESM 入口不被加载器接受；ESM 相对 chunk 也不被接受）。相对 chunk 只在 CJS closure factory 协议下可行；字体不能走 package asset 路由，可走插件自注册 webServer 路由，但与打包预算冲突 | L10、L12 | 方案 A 改写为 CJS chunk；字体子集化/只带拉丁字体/放宽预算，三选一 |
| P3 | **通过**（静态版本证据）。宿主内嵌 Chromium 152；容器查询宿主已在使用，CSS Custom Highlight 在 Chrome 105+ | L11、L12 | 无 |
| P4 | **通过**（approval 事件可订阅；`recentToolCalls` 数据源可得，但没有现成 API，要自建 fold） | L7 | `session/event` / `sessionProjections`；冷读用 `sessionQuery` |
| P5 | **不通过**（宿主 `MarkdownText` 不输出 `data-source-line-start/end`） | L12 | 插件自带的 markdown-it 渲染器（lab 已有，插件已依赖 markdown-it 15.0.3） |
| P6 | **不通过**（不能直接把现有合并工具当 `MergeHost`）。锁原语与 `mergeCheckout` 可复用，但要新增平台层，差 8 项 | L7 | 抽公共锁 + 新的 branch/head 合并函数 + 明确 review/gate 归属 |

一句话对计划的影响：L10 的 §4.8 方案 A（ESM 拆包）不能按 lab 原样落地；L12 的 Artifact 工作室应走全局主面板，批注层要自带 Markdown 渲染；L7 的 `MergeHost` 需要新建一层宿主适配，不能把 `cowork_checkout_merge` 工具直接包一层。

## 2. P1：左侧主区有没有插件可注册的插槽（Chat / Cowork 标签）

**结论：不通过。** 按问题原意（在主区顶部放 Chat / Cowork 这样的全局标签），宿主没有这个插槽。宿主的主区是「一个面板」而不是「一组标签」；但插件可以：

1. 注册一个新的全局主面板（`main` keyed slot），用侧栏入口（`sidebar.panellist`）或代码里的 `ctx.layout.selectPanel()` 打开。这是推荐给 Artifact 工作室的落点。
2. 注册会话级视图（`conversation.view`），它会出现在会话头部的标签条里，与 Chat 并排。这是 lab 界面里「Chat / Cowork 标签」最接近的形态，但它是**按会话**的，且保留会话头和输入框；dsh-cowork 已经用这条路径承载「工作项」视图。它不适合项目级的整页工作室。

### 证据

- `宿主 packages/client/ui-layout/src/client/index.ts:71-75`：`main` 是 `kind: 'keyed'`、`scope: 'root'` 的槽，注释写明「Central panel selected by sidebar entry id. The reserved `conversation` key hosts the Conversation; other keys receive no Session binding.」
- `宿主 packages/client/ui-layout/src/client/AppFrame.tsx:46-50`：主区渲染 `renderSlot('main', {}, { entryKey: panelId ?? 'conversation' })`，同一时刻只有一个面板；`:288-323` 的三列框架也没有主区标签条。
- `宿主 packages/client/ui-layout/src/client/service.ts:28-40`、`:72-78`：`ctx.layout.selectPanel(id)` 选择全局面板，id 未注册时抛错并保留原选择。
- `宿主 packages/client/ui-sidebar/src/client/contract/slots.ts:44-47`：`sidebar.panellist` 是列表槽，每个 entry 的 `id` 就是对应的 main key；`:99-104` 的 `SidebarPanelMetadata` 写明 `id` 与 main panel key 相同。
- `宿主 packages/client/ui-sidebar/src/client/index.ts:57-70`：侧栏从 `sidebar.panellist` 的 entry 同步面板列表，label 解析自注册项。
- 现成例子：
  - `宿主 packages/client/ui-schedule/src/client/index.ts:218-243`：先注册 `main` 的 `key: PANEL_ID`，再注册 `sidebar.panellist` 的 `id: PANEL_ID`。
  - `宿主 packages/client/ui-plugin-manager/src/client/index.ts:129-170`：同样模式，并用 `ctx.layout.selectPanel(PANEL_ID)` 从页面内部导航。
- 会话级标签条：
  - `宿主 packages/client/ui-conversation/src/client/contract/slots.ts:283-285`：`conversation.view` 是 `kind: 'list'`、`scope: 'session'`。
  - `宿主 packages/client/ui-conversation/src/client/apply.ts:210-221`：标签由 `conversation.view` 的注册项生成。
  - `宿主 packages/client/ui-conversation/src/client/skeleton/ConversationSession.tsx:222-253`：`role="tablist"` 的标签条；只在 `tabs.length > 1` 且非 blank 时出现。
  - `宿主 packages/client/ui-conversation/src/client/skeleton/DefaultConversationViews.tsx:32-40`：只渲染选中的 view；会话头和输入框仍在。
- dsh-cowork 已经用 `conversation.view`：`dsh-cowork src/client/index.tsx:44-48`、`src/client/work-item/view-registration.ts:34-40`（注册 id、order、label，注入 sessionId）。
- lab 的 Chat / Cowork 是模拟壳自己的东西，不是宿主能力：`lab web/src/host/shell.tsx:5`（注释）、`:27-31`（`MAIN_TABS`）、`:164-176`（自绘 tablist）。

### 对 L12 的影响

- **推荐**：工作室注册为全局主面板，例如 `main` 的 `key: 'cowork.studio'`，同时注册 `sidebar.panellist` 的 `id: 'cowork.studio'`（给用户入口）；活动流、资料条目里的「工作室」链接调用 `ctx.layout.selectPanel('cowork.studio')`。这与 lab `mainAreaNavigation.open('cowork')` 的语义一致：不改变当前 Session，只换中央面板。工作室是项目级数据，不需要 session 绑定，正好匹配 `main` 的非 `conversation` key。
- **不推荐**：如果产品坚持「和 Chat 并排的全局标签」，只能注册 `conversation.view`。代价是：标签是全局注册（每个会话都能看到），但选中状态按会话记忆；会话空白时不显示；会话头和输入框仍在；工作室如果依赖当前会话，会随会话切换而换上下文。它无法复刻 lab 那种替换整个主区正文的效果。
- 如果一定要「全局 Chat / Cowork 标签条」这个精确形态，需要宿主新增一个主区标签槽——这是宿主源码改动，V0.7 明确不做，应登记 KNOWN_ISSUES 并交宿主团队评估。

### 未核实

- 没有在运行中的宿主里挂载验证；以上是 slot 契约与 AppFrame 渲染路径的静态结论。
- dsh-cowork 当前客户端 `inject` 只有 `['slots']`（`dsh-cowork src/client/index.tsx:31`）；如果工作室内部要用 `ctx.layout.selectPanel`，需要把 `layout` 加进注入列表并过宿主的静态 precheck。仅靠侧栏入口打开则不需要插件自己注入 `layout`（侧栏内部调用）。

## 3. P2：client-modules 加载器、ESM/chunk 与 Excalidraw 字体

**结论（分子项）：**

| 子项 | 结论 |
|---|---|
| 加载插件的 ESM 入口 | **不通过**。加载器是 lazy CJS 表，入口按 classic `<script>` 执行，ESM 的 `import` / `export` 语法会直接失败 |
| 按相对路径取 chunk | **部分通过**。只支持 CJS closure factory 的 `client.<name>.js`，通过 `require.async('./client.<name>.js')` 加载；不支持原生 ESM chunk |
| Excalidraw 字体经 package asset 路由 | **不通过**。`/plugins/<pkg>/assets/` 的媒体类型白名单只有 svg/png/webp/jpg/jpeg，字体返回 404 |
| 字体经插件自注册的 webServer 路由 | **技术上可行**，但受打包预算约束：全量字体 13 MB，其中 Xiaolai 一个字体 12 MB；插件打包预算 6 MiB（压缩后）、解包 20 MiB |

### 证据

**加载器模型与入口**

- `宿主 packages/client/modules/src/client/manifest.ts:1-17`：文件头写明「browser peer of Node's internal ESM loader, built as a lazy CJS table」「executing a plugin bundle only REGISTERS its factory (`window.__ModuleLoader__.load({id, factory})`)」。
- `宿主 packages/client/modules/src/client/manifest.ts:362-374`：注册形状是 `{ id, chunk?, factory(require) }`，chunk 缺省表示包的 `client.js` 入口；`factory` 拿到的 `require` 带 `async` / `asset`。
- `宿主 packages/client/modules/src/client/system.ts:16-30`：默认的 bundle 传输是 classic `<script src>`，不是 `import()`；`:137` 构造函数采用该默认值。
- `宿主 packages/client/modules/src/client/system.ts:383-399`：`import(specifier)` 只解析 seed、已 materialize 的模块、boot graph 行或已注册 factory；没有「按 URL import 一个 ESM 入口」的分支。
- `宿主 packages/client/tsdown.client.ts:1-18`：宿主自己的构建预设也把插件客户端描述为 closure-factory artifact，externals 经注入的 `require` 解析，「no globals, no import map」。

**相对 chunk**

- `宿主 packages/client/modules/src/client/system.ts:39`：合法 chunk 名是 `/^client\.[A-Za-z0-9][A-Za-z0-9._-]*\.js$/`，即 `client.<name>.js`。
- `宿主 packages/client/modules/src/client/system.ts:46-64`：chunk URL 从包的 `client.js` 单资源地址推导，chunk 必须是 `client.js` 的同目录兄弟文件。
- `宿主 packages/client/modules/src/client/system.ts:334-350`：`require.async('./client.foo.js')` 才会走 chunk 分支；非 `./` 开头的 specifier 走 `import()`（模块表），不是任意 URL。
- `宿主 packages/client/modules/src/client/system.ts:354-381`：chunk 以 classic script 加载；脚本必须调用 `__ModuleLoader__.load({ id: 包名, chunk: 'client.foo.js', factory })`，否则报「bundle ... loaded without registering」。
- `宿主 packages/client/tsdown.client.ts:476-499`：宿主的 `asyncChunkRequirePlugin` 只在 `outputOptions.format === 'cjs'` 时把 `import('./chunk')` 改写成 `require.async('./chunk')`；ESM 输出直接跳过。
- `宿主 packages/client/tsdown.client.ts:928-947`：入口文件 `client.js`，chunk 文件 `client.[name].js`；banner 为 `window.__ModuleLoader__.load({ id, chunk?, factory: (require) => {`，footer 收口 `return module.exports`。
- `宿主 packages/client/web/src/platform.ts:8-17`：`react`、`react-dom`、`@deepseek-ai/cordis` 等是 shell 的 seed 模块，只能通过注入的 `require` 拿到。原生 ESM chunk 没有这条 `require`，不能共享宿主的 React / cordis 单例。

**字体**

- `宿主 packages/client/modules/src/assets.ts:17-25`：`PACKAGE_ASSET_MEDIA_TYPES` 只登记 `.svg`、`.png`、`.webp`、`.jpg`、`.jpeg`。
- `宿主 packages/client/modules/src/assets.ts:42-45`：媒体类型只按扩展名查这张表，查不到返回 `undefined`。
- `宿主 packages/client/modules/src/index.ts:1227-1256`：`assetResponse` 先 `require.resolve` 到文件，再按扩展名取媒体类型；`mediaType === undefined` 时 **404**（`:1247-1248`）。所以 `.woff2` 即使能 resolve 也不会被下发。
- `宿主 packages/client/modules/src/index.ts:201`、`:1185-1211`：chunk 路由只认 `client.*.js`，字体不能借 chunk 路由。
- 插件可以自注册任意 webServer 路由：`宿主 packages/host/webserver/src/index.ts:439-452`（`register`，支持 `exact` / `prefix`）；dsh-cowork 已有先例 `dsh-cowork src/app/dev-surfaces.ts:84-86`（注册 `/dsh-cowork/probe/health`）。
- 桌面壳会把应用请求转发给 Host：`宿主 apps/desktop/src/web-document.ts:97-120`；路径不限于 `/plugins`，所以插件自注册的字体路由在桌面模式下也可达。
- lab 的字体方案：`lab scripts/build.mjs:17-27` 把 `@excalidraw/excalidraw/dist/prod/fonts` 全量复制到 `web/dist/excalidraw-assets/fonts`；`lab web/src/panel/canvas-view.tsx:78-92` 设置 `EXCALIDRAW_ASSET_PATH` 并把 CSS 里的 `./fonts/` 改写成绝对路径。
- 字体体积（lab `node_modules` 实测）：`du -sh` 总计 13 MB，其中 `Xiaolai` 12 MB，其余拉丁/图形字体合计约 0.4 MB。
- 打包预算：`dsh-cowork package.json:12-17` 的 `files` 只有 `lib/**/*.js`、`lib/**/*.d.ts` 等；`dsh-cowork scripts/release/pack-check.mjs:16-18` 的预算是 packed 6 MiB、unpacked 20 MiB、`lib/client.js` 16 MiB；`:78-87` 是硬失败。字体若进包，必须改 `files`，并且 packed 体积会直接超过 6 MiB（woff2 已压缩，gzip 压不下去）。
- dsh-cowork 现在是单入口 CJS：`dsh-cowork scripts/build/build-client.mjs:1-12` 写明宿主加载器要一个 pre-bundled CJS closure；`:69-100` 用 esbuild `--format=cjs`、`--bundle`、`--external:react`，banner/footer 与宿主协议一致；没有 `splitting`。

### 对 L10（§4.8 按需加载）的影响

- 计划 §4.8 的**方案 A（构建改为 ESM 拆包）不能按 lab 原样落地**。宿主加载器不执行 ESM 入口，也不认原生 ESM chunk；lab 的 `esbuild --format=esm --splitting` 产物直接搬过来会加载失败。
- **方案 A'（建议评估）**：保留 CJS closure factory，把每个重型引擎做成一个 `client.<name>.js` chunk，主 bundle 里用 `require.async('./client.<name>.js')` 加载。协议上可行；但 dsh-cowork 的 esbuild 不支持 CJS 的 `splitting`，需要换 rolldown/tsdown 或手写多入口 + 相同的 banner/footer。每个 chunk 仍然 `require('react')`，共享宿主单例。这是能满足「首屏不包含 Excalidraw / React Flow / CodeMirror」的路线。
- **方案 B（原生 `import()` 绝对 URL）**：加载器不参与，插件要自己用 webServer 路由下发 ESM。只有重型引擎自带 React 并自建 React root 时才可能成立（否则另一个 React 副本的 hooks dispatcher 不对）；它拿不到宿主的 cordis / store / theme 上下文。静态读码无法确定 Excalidraw 这样做是否可行，需要一次真实挂载试验。不要把它当默认方案。
- **方案 C（保持单文件）**：最稳，但首屏 15 MB 级的现状不变；如果 A' 的构建成本过高，这是可接受的退路，需在 KNOWN_ISSUES 写明重估条件。
- 另有一条未评估的路线：把重型引擎拆成独立的客户端插件包（各自一个 boot row），主插件用 `ctx.modules.import()` 按需加载。它能复用模块表与 React 单例，但会改变包结构和 profile 依赖，L10 需要单独评估。
- **字体**：如果 L12 要 Excalidraw 画布，先做三个决定之一：只带拉丁字体（约 0.4 MB，放弃 Xiaolai 中文手写体）；对 Xiaolai 做子集化（体积取决于子集大小，需实测）；放宽 `pack:check` 预算（要评审）。全量 13 MB 与 6 MiB packed 预算不可兼得。走宿主 package asset 路由需要宿主扩展媒体类型白名单，这是宿主源码改动，V0.7 不做。

### 需要实测

- 用一个人造插件验证 `require.async('./client.foo.js')` 的加载、注册、materialize、HMR rev；确认 chunk 的 banner 与 `chunk` 字段。
- 用真实 Excalidraw chunk（CJS，`external: react`）在宿主里挂载，确认字体路由、`EXCALIDRAW_ASSET_PATH`、CSS 改写、无外网请求；确认 Chromium 是否对字体发 `Range`（若发，路由要支持 206 或至少正确响应 200）。
- 确认桌面壳转发自定义字体路由时的缓存头、content-type 与 `dsh-app://` 页面的同源策略。
- 确认打包后的体积与 `pack:check` 结果。

## 4. P3：内嵌 Chromium、CSS Custom Highlight 与容器查询

**结论：通过（静态代码与版本证据）。** 宿主内嵌 Chromium 152；CSS Custom Highlight 从 Chrome 105 起支持，尺寸容器查询从 Chrome 106 起完整支持（105 为部分支持）。两个特性都远低于 152。

### 证据

- 宿主源码 `宿主 apps/desktop/package.json:71`：`"electron": "^44.7.0"`；`宿主 pnpm-lock.yaml:806-808` 锁定 `44.7.0`。
- Electron 官方发布页：`v44.7.0` → Chromium `152.0.7977.130`、Node `24.21.0`（https://releases.electronjs.org/release/v44.7.0）；`v44.0.0` → Chromium `152.0.7977.54`（https://releases.electronjs.org/release/v44.0.0）。
- 本机安装的支持下限宿主：`/Applications/DSH Desktop 2.app` 2.0.18，`Contents/Resources/app/package.json:136` 为 `"@deepseek-ai/dsh": "0.2.1-rc.2"`；`Contents/Frameworks/Electron Framework.framework/Versions/A/Resources/Info.plist` 的 `CFBundleVersion` 为 `44.0.0` → Chromium 152.0.7977.54。
- 视觉通道的浏览器也够新：`dsh-cowork` 依赖 `playwright` 1.65.1（`dsh-cowork package.json:59`；视觉通道计划用同版本的 `@playwright/test`），其 `node_modules/playwright-core/browsers.json` 对应 Chrome for Testing `159.0.8154.6`。
- 容器查询：caniuse「CSS Container Queries (Size)」显示 Chrome 105 部分支持、106 起支持（https://caniuse.com/css-container-queries）。宿主自己已经在用：`宿主 packages/client/ui-chat/src/client/chat/ChatView.module.css:8,37` 的 `container-type: inline-size`，以及 `packages/client/ui-chat/src/client/chat/TurnNavigator.module.css:13`、`packages/client/ui-trajectory/src/client/TrajectoryTable.module.css:12` 的 `@container`。
- CSS Custom Highlight：Chromium Blog「Chrome 105 Beta: Custom Highlighting, Fetch Upload Streaming, and More」（https://blog.chromium.org/2022/08/chrome-105-beta-custom-highlighting.html）；API 为 `CSS.highlights`、`new Highlight(...)`、`::highlight(name)`。宿主源码里没有 `::highlight` / `CSS.highlights` 的现有用法（唯一含 `Highlight` 的命中是 ui-primitives 的 `new HighlightViewport()`，不是 CSS Custom Highlight API），但 Chromium 152 的版本已经覆盖 105。

### 对 L11、L12 的影响

- 不需要为这两个特性准备降级方案；lab 的批注层与窄屏布局可以照搬。若要防御未来宿主降级，可以加 `@supports (container-type: inline-size)` 与 `CSS.highlights` 特性检测，但不是必需。

### 未核实

- 没有在运行中的宿主里执行特性检测；结论来自 Electron/Chromium 版本与宿主现有 CSS 用法，不是运行时探测。
- 如果用户通过浏览器访问 Web 模式，浏览器版本不受宿主控制；CSS Custom Highlight 在 Safari 的较旧版本上可能不可用。本探针只回答宿主内嵌 Chromium。

## 5. P4：approval 事件与 recentToolCalls

**结论：通过。** 插件可以订阅 `approval/asked` / `approval/decided`；`recentToolCalls` 没有现成宿主 API，但数据源是齐的，需要适配器自己 fold。`writtenPaths` 有一个实质缺口：shell 工具写的文件拿不到。

### 证据

**approval 事件**

- `宿主 packages/core/session/src/index.ts:43-79`：`session/event` 是提交后的、fire-and-forget 的追加订阅，参数是 `(session, event)`；监听器异常被记录并吞掉，不影响提交。
- `宿主 packages/core/session/src/known-event-types.ts:25-26`：`approval/asked`、`approval/decided` 都在已知事件表里，会被持久化。
- `宿主 packages/interaction/user-approval/src/types.ts:44-53`：`approval/asked` 的载荷是 `{ id, toolName, callId?, reason? }`；`:55-60`：`approval/decided` 是 `{ id, outcome }`（`allowed-once` / `rejected` / `cancelled` / `unavailable`）。
- `宿主 packages/interaction/user-approval/src/index.ts:252-259`：先 append `approval/asked`，拿到结果后 append 配对的 `approval/decided`；每个 ask 恰好一个 decided。
- `宿主 packages/core/session/src/types.ts:506-529`：事件信封有 `seq` 与 `time`（Unix epoch 毫秒），没有 `at` 字段；适配器要转成 ISO。
- `宿主 packages/core/session/src/types.ts:369`：`tool/call` 有 `callId`、`name`、`arguments`（JSON 字符串）；`:383-393`：`tool/result` 有模型可见的 `message`、可选的失败身份与 `meta`。
- `宿主 packages/api/session-controller/src/list.ts:125-143`：`SessionSummary` 有 `running`、`blank`、`projections` 等，但**没有** `pendingApproval`；`:145-182` 的 `list()` 也不返回最近工具调用。宿主没有 `recentToolCalls` 方法（全仓 grep 无结果）。
- 宿主另有一个粗粒度的 `SessionState.pendingInput`（`宿主 packages/api/session-controller/src/types.ts:611-621`，值含 `approval` / `question` / `other`）：它只能说明「有 pending Remote 请求」，不带请求 id、开始时间或内容，不能替代 `approval/asked` 的折叠，但可以作为一致性校验。`SessionState.queue` 同时给出排队消息（`:615`）。

**recentToolCalls 的数据源**

- 实时：`session/event` 的 `tool/call` + `tool/result`，按 `callId` 合并；`command` 从 `tool/call` 的 `arguments` JSON 里取（bash 工具的参数名是 `command`，`宿主 packages/shell/tool-bash/src/index.ts:395-404`）。
- 退出码：bash 的结果文本里有 `[exit code: N]` 标记（`宿主 packages/shell/tool-bash/src/render.ts:41-60` 解析它）；`tool/result` 的 `message` 是模型可见内容，适配器要么解析这个标记，要么读工具自己的 `meta`（不是所有工具都有）。
- 输出：`tool/result.message.content` 里的文本，适配器自己截尾。巡检不回显全文（lab `src/ports/session-host.ts:35-45` 的契约）。
- 写入路径：
  - fs 工具的写/改结果在 `meta.diffs` 里，`宿主 packages/fs/tool-fs/src/diff.ts:76` 的 `diffsFromMeta` 能取出路径。
  - `fs/write-intent` / `fs/edit-intent` 是 waterfall 决策，不是写后审计；`fs/observed` 在读取时也会发出，不能用来判断写。不要把它们当成 `writtenPaths` 的来源（`宿主 packages/fs/fs/src/index.ts:58-93`）。
  - **shell 工具写的文件两个来源都覆盖不到**：bash 直接调 `ctx.shell`，不经过 fs 服务；`ShellRunResult` 只有 `exitCode` / `stdout` / `stderr` / sandbox 事实，没有写过的路径（`宿主 packages/shell/shell/src/types.ts:141-167`）。所以 `forbid_path` 规则在 bash 面前是绕得过去的，除非适配器在每次 bash 调用前后做 worktree diff，或者接受「best-effort」并把它写进规则语义。
- 冷读/重启用 `sessionQuery`：
  - `宿主 packages/session-query/session-query/src/index.ts:140-158` 的 `observeSession(sessionId)` 返回一个精确的 cut（含事件数组、cursor、projections），是异步的、官方推荐的分页/观察入口。
  - `:196` 的 `readSession(sessionId)` 读完整逻辑日志；`:176` 的 `searchEvents` 是按事件搜索。
  - `宿主 packages/core/session/src/index.ts:740-772`：`eventAt` / `snapshotEvents` / `ownEvents` 标了 `@deprecated`，Agent Note 明确「new calls are prohibited」（`.agents/notes/implemented/architecture/2026-09-09-deprecate-synchronous-session-event-reads.md`）。适配器不要用同步历史读取。
  - 如果要长期维护「最近 N 条调用」，更合适的是 `ctx.sessionProjections` 的一个纯 fold：`宿主 packages/session/session-projection/src/index.ts:272-274` 说明后注册的 unit 会在首次读取时 over in-memory log 折叠；`:322-338` 是 `register` 的 API。状态必须是纯 JSON，正好可以放一个有界的 `SessionToolCall[]`。但 `ProjectionDefinition.stateSchema` 是 `ZodType`，dsh-cowork 目前没有 `zod`（`dsh-cowork package.json:25` 只有 schemastery），而 `pack-check` 规定运行时依赖必须为空或经评审（`dsh-cowork scripts/release/pack-check.mjs:49-52`）；不想加依赖就用 `session/event` 内存 fold + `sessionQuery` 补种。
- dsh-cowork 现在已经有 `SessionProjectionsPort` 的结构化读取（`dsh-cowork src/platform/session-context.ts:23-29`、`src/app/apply.ts:348`），但只有 `snapshot`，没有 `register`；要用投影需要加一个结构化端口。

### 对 L7（看门狗 R1–R10、审批信号）的影响

- **审批**：适配器订阅 `session/event`，把 `approval/asked` 折成 `pendingApprovalSince`（用 `event.time`），`decided` 清掉；插件启动/宿主重启当作 `host_restarted` 处理（lab 的 `ApprovalSignal` 就是这么设计的，`lab src/ports/session-host.ts:47-54`）。`approval/asked` 没有 `command` 字段；要填 lab `ApprovalSignal.command`，用 `callId` 回查同一会话的 `tool/call` 参数。没有 `callId` 时为 null。
- **recentToolCalls**：没有现成方法，L7 要在适配器里实现一个 fold：
  - 实时路径：`session/event` 维护每个会话最近 50 条（lab `src/core/policy-check.ts:149` 的窗口是 50）。
  - 插件重载/宿主重启：fold 的内存态会丢；用 `sessionQuery.observeSession` 或 `readSession` 懒加载一次 seed，或者注册 `sessionProjections` unit 让宿主恢复。前者的成本是每次重启后第一次巡检要读整段日志；后者的成本是一个新投影 key 和 `stateSchema`。
  - 字段映射：`at = new Date(event.time).toISOString()`；`tool = tool/call.name`；`command` 从 arguments 解析；`exitCode` 从结果文本或 meta；`output` 截尾；`writtenPaths` 见上面的缺口。
- **策略检查**：`registry` 的 `forbid_path` 依赖 `writtenPaths`。如果只覆盖 fs 工具，bash 写的文件不会命中；L7 必须决定是加 worktree diff、还是把 `forbid_path` 的语义收窄到 fs 工具并在规则文案里写明。这个决定直接影响 P8 的「违反 N 次」是否可信。

### 顺带发现（超出 P4，未逐项核对）

lab 的 `ObservedSession` 还要 `archived`、`queuedMessageIds`、`totalTokens`（`lab src/ports/session-host.ts:10-27`）。宿主的 `SessionSummary` 没有这几个字段：`archived` 可从 workspace registry 的 `archivedSessionIds` 判断，`queuedMessageIds` 在 session state 的 `queue` 里（`宿主 packages/api/session-controller/src/types.ts:615`），`totalTokens` 需要另找 token-meter / telemetry 来源。L7 做 `SessionHost` 时要一并核对，本次没有展开。

### 未核实

- 没有构造真实审批做事件时序验证；载荷与顺序来自源码与测试定义。
- `fs/write-intent` 的 `actor` 到「哪个 session / 哪次 tool call」的映射没有核实；如果 actor 只到工具执行上下文，需要额外的关联键。
- 插件在宿主运行中被重载（HMR / 插件更新）时，未决审批是否会漏掉，没有实测；按源码，重载后不会重放历史 `session/event`，需要投影或 sessionQuery 补种。

## 6. P5：宿主 MarkdownText 的源码行锚点

**结论：不通过。** 宿主的 `MarkdownText` 不输出 `data-source-line-start` / `data-source-line-end`；整个宿主仓库里这两个属性出现 0 次。lab 的批注层按这两个属性定位（`lab web/src/panel/annotation-dom.ts:24,31`），迁回时不能直接复用宿主渲染器。

### 证据

- `宿主 packages/client/ui-primitives/src/markdown/MarkdownText.tsx:189-217`：根 `div` 只输出 `data-text-interaction-source` 和 `data-markdown-variant`，没有行号属性。
- `宿主 packages/client/ui-primitives/src/markdown/render.tsx:256-263`：`renderBlocks` 把 mdast 节点映射成 React 元素，没有给块级元素包 wrapper，也没有把 `node.position` 写成属性；`position` 只在 `MarkdownText.tsx` 里用作 key（`:53-55`）。
- `宿主 packages/client/ui-primitives/src/markdown/MarkdownDelegate.tsx:57-80`：delegate 只定制代码围栏、链接、图片与文件打开，没有块级包装钩子；不能靠它加行号。
- `宿主 packages/client/ui-sidebar-documentpreview/src/client/markdown/MarkdownBody.tsx:54`：文档预览的 Markdown 正文也是 `<MarkdownText>`，同样没有行锚点。
- `grep -rn "data-source-line" 宿主 packages apps` 结果为 0。
- lab 的依赖：`lab web/src/host/markdown-text.tsx:6,33-34` 自己用 markdown-it 的 `token.map` 打属性；`lab web/src/panel/annotation-dom.ts:24` 用 `data-source-line-start` 找块。

### 对 L12 的影响

- 批注层不能建立在宿主 `MarkdownText` 上。**替代落点**：插件的文档标签自己渲染 Markdown。lab 的 `web/src/host/markdown-text.tsx` 已经是 markdown-it + React 的独立实现，dsh-cowork 也已经依赖 `markdown-it` 15.0.3（`dsh-cowork package.json:57`），可以直接搬进插件的文档正文，保留 `data-source-line-start/end` 契约。README 里 lab 写的「迁回时换成宿主的 MarkdownText」这句话需要改：换过去就没有行锚点了。
- 如果批注还必须覆盖宿主原生渲染的聊天消息（不是插件自己的文档标签），那就需要宿主给 `MarkdownText` 加行号属性或块包装钩子——宿主源码改动，V0.7 不做。建议把批注范围限定在插件的文档标签/工作室里。
- 需要保持的契约：属性是 1 起、闭区间的行范围；没有 `token.map` 的块（如表格单元格）不带；批注层只依赖有属性的块级元素。lab 的 `annotation-dom.ts` 已按这个契约写。

### 未核实

- 没有在宿主 DOM 里做探针；结论基于源码与全仓 grep。
- 如果宿主未来版本加了行号属性，这条结论要重估；当前依据 0.2.2-rc.2 源码与 0.2.1-rc.2 安装包。

## 7. P6：现有合并锁与合并到 main 能否直接实现 MergeHost

**结论：不通过（不能直接实现）。** T2 的跨进程锁和 T6 的合并语义都在，但它们被封装在 `cowork_checkout_merge` 工具内部，面向的是「工作项/线程 clone 的分支」；lab 的 `MergeHost` 是「非阻塞拿锁 + 合任意 head + 冲突列表」的端口。两者之间要新增一层平台适配，并做 8 项对齐。

### 证据

**lab 的端口契约**

- `lab src/ports/merge-host.ts:7-15`：`acquire(taskId)` 非阻塞（被别的任务占用返回 false，同一任务重复拿返回 true）；`release(taskId)` 非持有者 no-op；`merge({ taskId, head })` 成功返回 commit，冲突返回 `RepoPath[]` 且不落盘。
- `lab src/core/merge-flow.ts:111-116`：先 `acquire`，false 直接返回 `locked`；拿到后 `merge`，无论结果都 `release`；`merge_ready → done` 的事件写在 `merge` 之后（release 之后）。
- lab 的 `head` 是主题分支 HEAD（`lab src/core/merge-permit.ts:51-67`），合并许可、评审、门禁都在 `mergePermit` 里先算过。

**dsh-cowork 的现状**（T2 = `ae91d64`「用跨进程文件锁串行合并」，T6 = PR #166 / `ea8b0fa`「验收后的工作项在 main 上合并」；决策记录 `.agents/notes/implemented/architecture/2026-11-30-topic-branch-merge-to-main.md`）

- T2 锁：`dsh-cowork src/tools/isolation.ts:92-98`（锁路径 `.dsh-cowork/merge.lock`，记录 `.lock`）、`:133-155`（`withMergeLock`：阻塞等待到 `waitMs`，超时返回 `checkout/merge-busy` 并带 holder pid）、`:758-775`（在锁内做分支探测、main 检查、工作树检查，然后合并）。`withMergeLock` 是文件私有函数，没有导出。
- 锁原语：`宿主 packages/util/atomic-write/src/index.ts:238-266` 的 `withFileLock` 用 `<pid>\n` 记录、`waitMs` 上限、指数退避；`:150-178` 的 `takeOverExitedLock` 只在记录里的 pid 已退出（ESRCH）时接管。`waitMs: 0` 可以近似「试一次，不等待」，但超时错误与普通错误共用同一条消息前缀。
- 配置：`dsh-cowork src/app/config.ts:36-44,165,211`，`merge.lockWaitMs` 默认 120000。
- T6 合并：`dsh-cowork src/domains/isolation/checkout.ts:575-...` 的 `mergeCheckout` 先从 clone `git fetch` 分支（`:634`），再 `git merge --no-ff <branch>`（`:657`）；成功时 `commit` 可能为 `null`（`:660-665`），冲突时 abort 并返回 `conflictFiles`（`:667-711`），其他失败走 `gitFailed` / `mergeFailed` / `notFound` / `dirty` / `pathGuard`。
- **`mergeCheckout` 的参数是 clone 目标，不是 head**：它没有 `head` 入参，合并的是 clone 里的同名分支。T6 的决策记录也写明合并对象是 `cowork/<id>` 分支，不是任意 SHA（`.agents/notes/implemented/architecture/2026-11-30-topic-branch-merge-to-main.md`）。
- T6 决策记录结尾已经预告：「这些由 V0.7 L7 承接，届时 `MergeHost` 直接使用 T2 的锁和这里的合并语义。」方向与下面的可行路径一致；它没有展开 head 绑定、结果类型和 review/gate 归属，这三项是本探针补的。
- 工具层的前置条件：`dsh-cowork src/tools/isolation.ts:432-...` 的 `mergeWorkItem` 要求工作项 `status === 'reviewing'`（`:440-446`），从 clone 重新读 head（`:469-480`），要求同一 head 的 pass 评审（`:482-500`）、评审 base 仍是祖先（`:502-513`）、`mergeGate` 通过（`:514-521`），然后才 `mergeCheckout`（`:523`），最后在锁内做 teardown 与索引写入（`:546-...`）。
- `mergeGate`：`dsh-cowork src/domains/review/review-request.ts:1019-...`，要求 request 非空、status `pass`、workItemId 非空、工作项状态可合并、head 与评审 head 一致。
- `cowork_checkout_merge` 只接受 `workItemId`（首选）或已弃用的 `threadId`，不接受任意 head（`dsh-cowork src/tools/isolation.ts:747-752`）。

### 差异清单

1. **没有公开的 acquire/release**。T2 的锁是工具内部的一次性 `withMergeLock`；lab 需要跨 `acquire` → `merge` → `release` 持有，并且同一任务重复 acquire 返回 true。要抽成 domain 层的有状态锁（或 lease）。
2. **阻塞语义不同**。T2 最长等 120 秒后返回 `checkout/merge-busy`；lab 的 `acquire` 立即返回 false，由 `merge-flow` 下一轮再试。适配器要用 `waitMs: 0` 做 try-lock，并自己记录 holder taskId；不能直接复用 `withMergeLock` 的阻塞行为。
3. **合 head vs 合分支**。`mergeCheckout` 只会 fetch + merge clone 的分支；lab 传的是 `head` SHA。适配器要么先验证「clone 分支 HEAD === head」再合分支，要么新增一个能合任意 head（或临时 ref）的函数；现有函数没有 head 参数。
4. **taskId → clone / branch 的映射缺失**。lab 的 `TaskId` 没有 clone 路径或分支字段；dsh-cowork 的分支由 `work-item` / `thread` id 推导，clone 必须位于仓库的 `.dsh-cowork/...` 下，且要过路径守卫（`dsh-cowork src/domains/isolation/checkout.ts:112-135,275-320`）。L7 的「每主题 clone」必须先定义 topic 的 `IsolationTarget`（`rootRelative` / `branchPrefix`）并把它和 taskId 绑定，否则 `MergeHost.merge` 不知道该合什么。
5. **前置条件在工具里，不在 `mergeCheckout` 里**。main 必须被检出、主仓库工作树必须干净——这些写在 `dsh-cowork src/tools/isolation.ts:762-780`；`mergeCheckout` 本身不检查当前分支，也不预检 `MERGE_HEAD`（它只在合并失败后发现残留合并并 abort，`:717-733`）。直接调 `mergeCheckout` 会把内容合进当前检出的任意分支，必须由新的适配层补上检查。
6. **review/gate 的归属冲突**。工具要求 dsh-cowork 自己的评审请求（同一 head 的 pass）和 `mergeGate`；lab 的 `merge-flow` 已经用 `mergePermit`（评审 verdict + 门禁结果 + 交叉路径）放行。走工具 = 双重门禁 + 写 dsh-cowork 的工作项索引 + teardown；走 `mergeCheckout` = 绕过 `INV-SAFE-1` / `INV-FLOW-1`。V0.7 必须明确：要么让 Super-Agent 任务使用工作项 checkout 并把 lab 的 `mergePermit` 结果映射成评审请求（重、但保留现有不变量），要么承认 lab 的 permit 是新的门禁并新增/改写不变量（轻、但要在 L7 的 invariant delta 里说明）。不能两条都做。
7. **结果类型太窄，且 `commit` 可能为空**。`MergeHost.merge` 只有 `{ ok: true, commit }` 和 `{ ok: false, conflicts }`；真实的 `mergeCheckout` 还会返回 `notFound` / `dirty` / `gitFailed` / `mergeBusy` / `pathGuard`，成功时 `commit` 也可能因 `rev-parse` 失败为 `null`。适配器要么把非冲突失败抛出（`merge-flow` 现在不捕获异常，会直接冒泡），要么扩展端口（`lab src/ports/` 由 Claude 维护，属于契约变更）。这是移植前要拍板的一处。
8. **store/event 所有权与锁序**。`mergeWorkItem` 在锁内写 dsh-cowork 的工作项索引并 teardown；lab 的 `merge-flow` 在 `release` 之后写自己的 `task.status_changed` / `assignment.released`。T2 的固定顺序是「合并锁 → store 写锁」；如果把 lab 的事件写进锁内，要保持同一顺序；如果留在锁外，另一个合并可以在状态写入前插进来。两种都可以，但要和 T2 的注释、T6 的决策一致，不能悄悄改变锁序。

### 可行路径（建议 L7 评估）

- 把 `withMergeLock` 和锁路径抽到 `src/domains/isolation/merge-lock.ts`，提供一个 `tryAcquire(holderId, { waitMs: 0 })` 的 lease；工具改为使用同一个 lease，行为不变（T2 的测试照跑）。holder taskId 的重复 acquire 在 lease 内记账。
- 在同一 domain 新增 `mergeTopicToMain({ repoPath, branch, expectedHead })`：检查 main / 干净 / 无 `MERGE_HEAD`；`git rev-parse <branch>` 必须等于 `expectedHead`（防评审后分支移动）；fetch + `git merge --no-ff`；返回 `{ commit }` 或 `{ conflicts }`，其他失败保留稳定错误码。可以复用 `mergeCheckout` 的内部步骤，但要先把「检查当前分支」和「分支/head 绑定」补进去。
- 定义 topic 的 `IsolationTarget`（例如 `rootRelative: '.dsh-cowork/topics'`、`branchPrefix: 'cowork/topic-'`），在派发时把 `taskId → target/branch` 写进平台状态；`MergeHost` 适配器用这个映射。
- 先定 review/gate 归属（差异 6），再定端口结果类型（差异 7）。这两项决定会改变 L7 的工作量和不变量，应该在写实现前由计划 owner 拍板。
- 用真实 git 仓库做测试：两个进程并发合并、冲突、非 main、脏工作树、head 在评审后移动、锁超时 / 崩溃接管；对照 lab `MemoryMergeHost` 的语义（`lab src/adapters/memory/index.ts:220-245`）。

## 8. 对计划步骤的汇总结论

- **L10（§4.8 按需加载）**：方案 A 需要从「ESM 拆包」改写成「CJS closure chunk」；否则只能退回单文件。字体是独立的打包/体积问题，不是加载器问题。方案 B 不是等价替代，只有在重型引擎能自带 React 并自建 root 时才可能成立，需实测。
- **L11（Cowork 面板）**：P3 通过，容器查询与 Custom Highlight 都可用；不需要为兼容性改界面。
- **L12（文档标签与工作室）**：
  - 工作室挂到全局主面板（`main` + `sidebar.panellist`），不要等「Chat / Cowork 标签槽」；
  - 批注层的 Markdown 渲染要自带（markdown-it 已在依赖里），不要换成宿主 `MarkdownText`；
  - 画布字体要么子集化/只带拉丁字体，要么改打包预算，要么去宿主团队要字体资源路由（V0.7 不含宿主改动）；
  - 会话级的 `conversation.view` 只用于工作项查看器这类「跟会话走」的视图，不用于项目级工作室。
- **L7（宿主适配器）**：
  - 审批信号：可直接订阅 `session/event`；`recentToolCalls` 要自建 fold，`writtenPaths` 对 bash 不完整，`forbid_path` 的语义要先定；
  - `MergeHost`：不能直接包 `cowork_checkout_merge`；需要抽锁、补 head/分支绑定、定 review/gate 归属、扩结果类型；
  - `SessionHost.listSessions` 的 `archived` / `queuedMessageIds` / `totalTokens` 还要另外核对（本文未展开）。

## 9. 建议登记 KNOWN_ISSUES 的项（本文不修改 KNOWN_ISSUES）

按计划 L0 的规则，以下探针不通过项应由计划 owner 登记，归属步骤写 L7 / L10 / L12：

1. P1：宿主没有全局主区标签槽；工作室改为全局主面板，若产品要求精确的 Chat / Cowork 标签条则依赖宿主扩展。
2. P2：插件 ESM 入口 / ESM chunk 不被 client-modules 加载；§4.8 方案 A 需改写为 CJS chunk 或退回单文件。
3. P2：Excalidraw 全量字体 13 MB 与 `pack:check` 6 MiB packed 预算冲突；需决定子集化 / 只带拉丁字体 / 放宽预算。
4. P5：宿主 `MarkdownText` 没有源码行锚点；批注层只能用于插件自渲染的文档，宿主聊天消息的批注依赖宿主改动。
5. P6：`MergeHost` 不能直接由现有合并工具实现；需新增平台层并明确 review/gate 归属与结果类型。

P3 通过、P4 通过（有实现工作量），不登记为不通过项；P4 的 `writtenPaths` 缺口建议作为 L7 的实现决定记录，而不是探针失败。

## 10. 未核实与需要实测的清单

- 没有运行宿主、没有构建、没有跑 Chromium；所有结论都是静态读码 + 官方版本元数据。
- P1：没有在宿主里挂载 `main` / `conversation.view`，槽的运行时行为（注册顺序、`selectPanel` 抛错路径）未实测。
- P2：没有用人造插件验证 chunk 协议；没有用真实 Excalidraw chunk 验证字体路由、Range、content-type、`EXCALIDRAW_ASSET_PATH`；没有测桌面转发自定义路由。
- P2：方案 B 的「自带 React + 独立 root」是否能让 Excalidraw 正常工作，未实测；这是一个需要 spike 的问题。
- P3：特性支持来自版本与现成 CSS；没有在宿主里执行 `CSS.highlights` / `@container` 的运行时断言。
- P4：没有构造真实审批事件；`fs/write-intent` 的 actor 到 session/call 的映射未核实；插件热重载时未决审批的补种未实测。
- P5：没有 DOM 探针；基于源码与全仓 grep。
- P6：没有做真实合并的集成测试；所有差异来自源码；`mergeCheckout` 能否安全重构出 `expectedHead` 绑定未验证。
