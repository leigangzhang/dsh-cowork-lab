# AGENTS.md — dsh-cowork-lab

**新会话先读 [docs/super-agent-handoff.md](docs/super-agent-handoff.md)**（Claude 与 DSH 共用的交接文档），再读它索引里当前阶段的 `docs/handoff/P*.md`；会话结束前把新决定和状态补进阶段文档。

本仓库是 dsh-cowork Super-Agent 的原型。协议和核心代码定稿后原样迁回 dsh-cowork；原型壳、模拟适配器、演示数据可以丢弃。流程从轻：改动走 PR（不做逐行评审），不跑 dsh-cowork 的 invariants、fallow、change-scope、覆盖率门禁。

**Antigravity 看这里**：你的职责、可改范围、流程和验收标准在 [docs/handoff/antigravity.md](docs/handoff/antigravity.md)。它与下面第 1、4、6 节不一致时，对 Antigravity 以它为准；第 2、3、7 节照样遵守。

## 1. 目录所有权

| 目录 | 谁写 | 说明 |
|---|---|---|
| `src/protocol/` | **只有 Claude** | 协议类型、事件目录、工具参数、面板接口。见第 2 节。 |
| `src/ports/` | 只有 Claude | 宿主能力接口。 |
| `src/core/` | 接口与规则注释：Claude；函数体：DSH | 按 `tests/rules/` 的用例补实现。不改导出的类型和函数签名。 |
| `tests/rules/` | 用例：Claude；`*.pending` 标记：DSH 只能删 | 期望值是规则的定义，不能改。见第 3 节。 |
| `tests/core/`、`tests/fixtures/` | DSH 可以加 | 加用例可以，改已有用例的期望值要先问。 |
| `src/adapters/` | DSH | 内存适配器（原型用，可丢弃）；以后的调试端口适配器也放这里。 |
| `web/src/host/` | DSH | 宿主模拟，可丢弃。 |
| `web/src/panel/` | DSH（DAG、收件箱原位展开、批注层三个界面由 Claude 写） | 界面原型，定稿后迁回。 |
| `web/src/shared/` | **不改** | 从 dsh-cowork 复制的共享控件和 theme.ts，见该目录 README。 |
| `e2e/` | 脚本：两边都可以加；截图基线：按第 4 节更新 | 定稿后原样带回 dsh-cowork 当验收。 |
| `design/`、`visual/` | 只有 Claude | 设计参考图、设计规则、像素对比脚本与阈值。 |
| `docs/` | 两边 | `docs/protocol.md` 只有 Claude 改。`docs/super-agent-handoff.md` 与 `docs/handoff/` 两边都补，只追加新决定和状态；改已定的决定要先问用户。 |

并行会话按上表划分写集合；同一时刻一个目录只有一个会话在写。

## 2. 协议不可擅改

- `src/protocol/` 和 `docs/protocol.md` 的任何改动（加字段、改名、改枚举值、改事件载荷）都是协议变更，由 Claude 做。
- 实现时发现协议不够用：不要绕过（不要在别处另定义同义类型，不要用 `as any`、`unknown` 转型、额外的字符串约定），在交付说明里写清「缺什么、为什么」，停在那里等协议更新。
- 协议版本号在 `src/protocol/panel.ts` 的 `PROTOCOL_VERSION`；只有 Claude 改。

## 3. 规则测试

- `tests/rules/*.test.ts` 是调度器、路由器等纯函数的表格用例，规则正文写在对应 `src/core/*.ts` 的文件头。**以用例为准。**
- `tests/rules/<模块>.pending` 文件存在时，该模块的用例以 todo 运行（失败显示为 `# TODO`，不让 `npm run check` 变红）。
- 补完一个模块的实现：删掉它的 `.pending` 文件，`npm run check` 全绿才算完成。不能把 `.pending` 加回去，不能改期望值，不能跳过或删除用例。
- 认为某条用例的期望值错了：在交付说明里写出用例名和理由，由 Claude 决定。

## 4. 界面

- 界面只拼共享控件（`web/src/shared/ui/`）和本仓库已有的面板组件；不引入新的 UI 库。复用库只复用引擎（React Flow、CodeMirror、Excalidraw），外观由我们的组件和 token 画。
- 颜色只用 `var(--cwk-*)`；不写裸色值。字重 ≤ 500。圆角只用 `var(--cwk-radius-*)`（4 / 8 / 12 / 16 / 20 / 28）。
- 风格：Google 文档式——浅灰蓝底、白色圆角面板、下划线标签、浅色按钮、少边框。
- 每个界面每种状态都要有截图基线：亮 / 暗 × 宽 / 窄（`e2e/` 里按 `shell.spec.ts` 的写法）。
- 截图基线只有 macOS 一套，**不入 git**，在两台 Mac 之间用 `npm run shots` 同步（说明在 `scripts/shots.mjs` 文件头）。新克隆或切分支后先 `npm run shots -- pull`。只有有意的界面改动才更新基线（`npm run e2e:update`），更新后 `npm run shots -- push`，并在交付说明里列出改了哪些、为什么。
- 云端会话（Linux）的 e2e 只跑行为、不比截图；改动可能影响界面时在 PR 里写明「待 Mac 截图确认」，在 Mac 上跑过才合并。

## 5. 检查

只有三类，界面按设计稿对齐时再加一条像素对比：

```bash
npm run check   # typecheck（核心 + 前端）+ 单测与规则表格测试
npm run e2e     # 构建前端 + Playwright 端到端与截图对比（先 npm run shots -- pull 取基线）
npm run visual:diff   # 与设计稿的像素对比
```

本机 Chromium 版本与 `@playwright/test` 不一致时：`PW_CHROMIUM_PATH=/path/to/chrome npm run e2e`。

## 6. 交付

Claude 与 DSH 之间的任务、问题、协议缺口、侦察结果都走交接队列（`docs/handoff/queue/`，说明见 [docs/handoff/README.md](docs/handoff/README.md)）。会话开头 `npm run handoff -- list --to dsh` 看待办，结尾 `npm run handoff -- check` 再提交。

**自动开工**：Claude 经 dsh-any-agent MCP 给 DSH 派工、验收，全程不等用户指令（2026-12-05 用户定）；拿到工单或「下一步」直接做，不用再问用户确认；只有删除、改外部文件或配置、改已定的决定这类不可撤销或越界的事先问（见第 7 节）。

每次交付（推到 main 前）在说明里附上：

1. `npm run check` 的输出尾部（tests / pass / fail / todo 计数）；
2. `npm run e2e` 的输出尾部；
3. 改动或新增的截图基线路径，已 `npm run shots -- push`；界面改动在 PR 里附截图，不要提交 PNG；
4. 一段 diff 摘要：改了哪些目录、为什么；
5. 协议缺口或对规则用例的异议（如果有）。

Claude 只看这些证据，不逐行评审。

## 7. 约束

- 不读取或回显凭据、DSH profile、`.env`。
- 不在本机 deepseek-harness 里运行命令（只读源码）；不改宿主源码。
- 改配置和外部文件先给用户看 diff。
- 版本与 dsh-cowork 对齐：React 18.3.1、TypeScript ^5.9、esbuild 0.28.2；升级要两边一起。
