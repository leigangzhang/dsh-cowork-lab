# dsh-cowork-lab

dsh-cowork Super-Agent 的原型仓库：协议、核心规则（调度器、路由器、看门狗、消息总线）和界面原型。定稿后按模块迁回 [dsh-cowork](https://github.com/leigangzhang/dsh-cowork)。

- 交接文档（新会话先读）：[docs/super-agent-handoff.md](docs/super-agent-handoff.md)
- 给 DSH 和其他代理的规则：[AGENTS.md](AGENTS.md)
- 协议说明：[docs/protocol.md](docs/protocol.md)

## 开始

```bash
npm install
npm run shots -- pull   # 从 Mac mini 取截图基线与参考图（不入库，只在两台 Mac 上有用）
npm run check      # typecheck + 单测 + 规则表格测试
npm run e2e        # 构建前端 + Playwright（只在 macOS 上比截图）
npm run dev        # 构建监听 + http://127.0.0.1:4173
```

Node ≥ 22.19（测试直接跑 `.ts`，依赖 Node 的类型擦除）。

## 目录

```
src/protocol/   协议：数据模型、任务状态机、补丁、四个新工具、事件目录、面板接口与 SSE
src/ports/      宿主能力接口：时钟、事件日志、会话、定时、键值、面板推送
src/core/       核心模块：plan-store、scheduler、router、watchdog、bus（P0 只有接口和规则）
src/adapters/   适配器：memory（原型与单测用）
tests/rules/    调度器、路由器的表格用例（P0 先红：todo 运行）
tests/core/     已实现部分的单测
web/            前端壳：宿主模拟（右侧栏标签、sessionId、SSE）+ Cowork 面板
e2e/            Playwright 脚本（截图基线不入库）
```
