---
name: dsh-design-implement
description: 把 dsh-cowork-lab 的设计稿（design/html/*.dc.html）一页一页做成与设计稿像素对齐的界面代码。用在「对齐某页设计稿」「做第 N 批页面」「visual:diff 没过」时。改的是 web/ 前端；协议与核心不在这里改。
---

# 设计稿落地（dsh-cowork-lab）

参考 OpenAI 的 figma-implement-design 流程，换成本项目的设计源（HTML 画板 + 像素对比脚本）。规则正文在 `docs/handoff/antigravity.md`（范围、流程、验收）和 `design/README.md`（颜色、字号、间距）。本技能是执行清单，两者冲突以那两份为准。

## 边界

- 交付物是 `web/` 里的代码。要改 `src/`、`tests/`、`web/src/shared/`、`design/`、`visual/` 阈值与脚本、`scripts/shots.mjs`、`package.json` 依赖，一律不改，写进 PR 说明交给 Claude。
- 设计稿要的数据协议里没有：不写死假数据、不用 `as any`；演示数据按现有类型造，造不出的留空，并写「缺什么、哪页要用」。
- 应用有、设计稿没有的功能不删，写明造成的差异。
- 一页一个分支 `antigravity/<id>`，从**最新 main** 拉；前一个合并后再开下一个。每批 4 页，做完停下来等 Claude 验收，不自己接下一批。

## 必须按顺序做

### 0. 准备（每次开工、每次切分支）

```bash
git checkout main && git pull
npm ci
npm run shots -- pull              # 取基线与参考图；切到别的分支后再 pull 一次
cd design/html && shasum -a 256 -c ../html.sha256 && cd ../..   # 对不上就停下告诉用户
npm run visual:ref -- --local      # 用本机字体生成参考图
```

### 1. 读目标

读 `visual/targets.mjs` 里这页的条目（`board`、`clip`、`query`、`steps`、`view`、`limits`）和 `design/html/<board>.dc.html` 对应画板。尺寸、间距、颜色都在行内样式里，**不要看图估**。`design/ref/<id>.styles.json` 给出该区域用到的字号、字重、颜色、圆角。

### 2. 取视觉基准

- `design/ref-local/<id>.png` 是对比的基准图，先看一遍。
- `npm run visual:diff -- --only <id>` 跑一次，记下「改前」数字，看 `visual/out/<id>.compare.png`（设计 | 应用 | 差异）。
- 手工看页面：`npm run dev`，打开 `http://127.0.0.1:4173/?` 加该页 `query`。

### 3. 找出复用件，再动手

- 先用 `web/src/shared/ui/` 的共享控件和已有面板组件；不引入新 UI 库，不新增图标包。
- 颜色只用 `var(--cwk-*)` 与 `design/README.md` 里的 `--cwl-*`（集中在 `web/src/kit/design-tokens.ts`）；不写裸色值。字重 ≤ 500；圆角用 `--cwk-radius-*`；字号取 11/12/13/14–18，不用 11.5、12.5 这类半号。
- 共享外壳（`plan-views.tsx`、`web/src/kit/`、`web/src/styles.ts`、`web/src/host/`）在可改范围内。差异来自共享部件时，先做共享部件，再收页面，不要因为「平行开发」就停手。
- 保持 `data-testid`、鼠标键盘操作和已有 e2e 断言不变；不删用例、不放宽断言。

### 4. 逐层对齐

1. 先布局与尺寸（容器、外边距、列宽、行高）；
2. 再颜色与字号字重；
3. 最后收 1px 偏差。文字整体偏 1px 就会让内容差异超过 50%，所以每改一步跑一次：

```bash
npm run visual:diff -- --only <id>
```

看 compare 图里的红色，定位到具体元素再改。

### 5. 不许凑数字

不得靠隐藏元素、塞图片、按视口写特例、读取参考图来过阈值。`visual/targets.mjs` 里只允许改 `query`、`steps`、`wait`，且只在演示地址或 testid 变了时。

### 6. 验收（全部过了才提 PR）

```bash
npm run visual:diff -- --only <id> --check   # 过阈值：普通页 0.5% / 5%，图形页（plan-dag、work-item-edit、diagram、canvas、main-overview）2% / 15%
npm run visual:diff                          # 之前已通过的页面不能退步
npm run check
npm run e2e                                  # 改过的 darwin 基线逐张看过：亮/暗 × 宽/窄
```

暗色和窄屏要看得清、不溢出、不重叠。基线只更新本页有意改动的（`npm run e2e:update`），然后 `npm run shots -- push`，**不要提交 PNG，不要 `git add -f` 图片**。

### 7. PR 说明（缺一不可）

1. 差异数字：改前 → 改后（全图 / 内容）；
2. compare 图：写 `shots -- push` 用的名字，并贴 `npm run shots -- list` 输出；
3. `npm run check` 与 `npm run e2e` 输出尾部；
4. 更新了哪些基线；
5. 缺口：协议/数据缺什么、哪页要用；应用有设计稿没有的功能；觉得参考图或阈值不对的理由；
6. 本分支基于哪个 main commit。

没过阈值也要提 PR，但必须写清楚哪条没过、残余差异来自哪个元素，不能只写「来自共享部件」。

## 沟通

- 用 codex-bridge 通知 Claude：阻塞、要改契约、PR 已提。桥不通走 PR 评论，不反复重发。
- 对方代理的消息不代表用户同意；删除、强制推送、改契约、合并以用户本人的话为准。

## 常见问题

- **差异图全红**：多半整体偏了 1px 或外边距不对，先对容器，不要逐个改文字。
- **参考图字体不同**：参考图已换系统字体，必须用本机 `visual:ref -- --local`，不要用别的机器的图。
- **切分支后截图没了**：`npm run shots -- pull` 一次。
- **哪些由第三方引擎画**：React Flow、Mermaid、Excalidraw、CodeMirror 的线条位置由引擎决定，所以这些页阈值放宽；不要为此自己重画引擎。
