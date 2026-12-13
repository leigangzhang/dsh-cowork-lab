# T-0074 等价变异复核报告（A 组）

日期：2026-12-13。复核对象：`docs/handoff/mutation/T-0070.md`（60 条）与 `docs/handoff/mutation/T-0071.md`（63 条）登记的等价变异与测试债务，共 123 条，分布在 `src/core/` 的 15 个文件。两份报告另外 4 个文件（`watchdog.ts`、`markdown-tools.ts`、`replan.ts`、`document-projection.ts`）没有等价/债务登记，只有补测试杀死的存活变异，不在本单复核范围。

复核方式：逐条读登记行与它的消费方，手工应用该变异并构造能区分的输入；能区分出来的在 `tests/core/<模块名>-review.test.ts` 写用例，应用变异确认断言失败（或死循环）后把源码还原。不能区分的写清为什么对任何调用方输入都不改变可观察行为。`src/`、`tests/rules/` 和已有用例都没有改。

## 结论

- **维持 109 条**：逐条复核后仍成立，每条的依据见下表。
- **推翻 6 条并写了用例**：
  - `diagram-map.ts:186` condition-false `c2650180fa3e0c2d`：`close < 0` 被去掉后，`end = -1 + right.length` 并不总是 0；多字符右定界符时 `end` 是 1/2，`parseChain` 会绕回箭头处重解析同一节点，输入 `flowchart TD\nA --> B((` 不终止。原登记「end 被置 0，parseEdge 必失败」只对单字符右定界符成立。用例在变异下不终止，运行器先判 timeout、复核后以 killed 计为已检出。
  - `studio-export.ts:172` comparison-boundary `020d66fc66407b56`（`<` → `<=`）：`assetLibrary(assets: Iterable<StudioAsset>)` 是公开入口，类型不保证 `assetId` 唯一；两条同 `assetId`、同 `createdAt` 的素材在 `<=` 下会被翻转，原实现保持输入顺序。
  - `document.ts:169:40` nullish-fallback `7c6f093c8da746da`：去掉右操作数的 `?? 0` 后，`5 - undefined` 是 `NaN`，`NaN || compareText` 会走 createdAt 比较，而不是「按 0 排最前」；null 锚点批注会被 createdAt 更晚的批注挤到后面。
  - `runtime-view.ts:361:78` comparison-boundary `3d48fac9a6913078`：两个待批准时间戳表示同一瞬间但字符串写法不同（`...:00Z` 与 `...:00.000Z`）时，`<` 保留先出现的 `IsoTime`，`<=` 换成后出现的；`health.oldestApprovalSince` 是返回字段，字符串差异可观察。
  - `approval-tracker.ts:54:51` comparison-boundary `9aa104ad53538e42`：同上，`pendingApprovalSince` 直接返回该字符串。
  - `plan-store.ts:74:30` condition-false `c6450829e30451a8`：`>` → 0 会让同码问题的比较循环继续到后面的 `taskIds`；`validatePlanDraft` 排好序的两条 `scope_overlap`（如 `[A1, Z1]` 与 `[B1, C1]`）会被 `C1 < Z1` 再翻转，`importPlan` 返回的问题顺序改变。
- **改判 8 条**：原 9 条测试债务里，`plan-store.ts:74:30` condition-false 被上一条用例推翻；其余 8 条改判为 `semantic-identity`。它们只把比较器在相等/大于键上的返回值从 0 改成 1（或反过来），而该比较器只被 `Array#sort` 消费；V8 的排序只按 `comparefn(...) < 0` 分侧，0 与正数同侧。用 2 到 2000 个元素的随机数组、全是相等键的数组和两段升序的归并输入复跑，均无顺序差异；`plan-store` 的 `90:11` 提前返回 0 也只发生在调用方已按完整 `taskIds` 排序的输入上，后续差异必为正数，0 与正数同侧。
- 复核后本组登记等价 117 条（109 + 8），测试债务 0。逐文件复跑累计 survived 117；`diagram-map` 另有 3 个既有 timeout（不是漏测）。186 condition-false 的用例在变异下先被判 timeout、复核后以 killed 计，说明它确实被检出，不是等价。

## 逐条结论

### `src/core/diagram-map.ts`（25 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 155 | condition-false | `537e8ba864269fec` | 维持 | `splitLines` 只给 `diagramSourceMap` / `parseFlowchart` / `parseSequence` 用：头部和每条语句都 `trim()`；`elementDefinitionRange` 自己按 `\n` 切并另去 `\r`。保留行尾 `\r` 不进任何输出。 |
| 160 | comparison-boundary | `83b0de32fd2a17af` | 维持 | `cursor === text.length` 时 `text[cursor]` 是 `undefined`，`/\s/u.test(undefined)` 为 false，循环与原来同时结束。 |
| 185 | arithmetic | `eaf43230f6f8a794` | 维持 | `end - left.length` 只落在 ID 的最后一个字符或左定界符内；ID 字符集是 `[\p{L}\p{N}_]`，每组左定界符不含自己的右定界符，第一个右定界符位置不变。 |
| 186 | condition-false | `c2650180fa3e0c2d` | **推翻** | 多字符右定界符时 `end = right.length - 1`（1 或 2），不是 0；`flowchart TD\nA --> B((` 会让 `parseChain` 绕回箭头重解析同一节点，不终止。用例：`diagram-map-review.test.ts`。 |
| 186 | comparison-boundary | `07cf5f35e41a07d2` | 维持 | 搜索起点 `end + left.length >= 2`，`indexOf` 不可能返回 0；`close <= 0` 与 `close < 0` 只在 0 处不同，到不了。 |
| 221 | condition-false | `2d87455565abc8ad` | 维持 | 空边标签在 `touchEdge` 里用 `label ?? ''` 写成 `''`；已有边更新条件 `label !== null` 对 `''` 也只会写回 `''`。 |
| 234 | comparison-boundary | `62b46341ff707fc4` | 维持 | `indexOf('|', end + 1)` 起点 ≥3，`close` 不会等于 0。 |
| 236 | condition-false | `9656c6e331edd4e3` | 维持 | 同 221：`raw === ''` 与 `raw === null` 都让 `touchEdge` 得到 `''`，已有边也只写回 `''`。 |
| 283 | comparison-boundary | `e6aaecfb58d358a2` | 维持 | `index === text.length` 时 `char` 是 `undefined`，不命中引号、括号、分号任何分支，循环同样结束。 |
| 304 | arithmetic | `536c755afcc69bf1` | 维持 | `labelStart` 处是 `[`；`labelStart - 1` 是 ID 字符或空白（若前一个非空字符是 `]`，`parseSubgraph` 已在 `rest[labelStart] !== '['` 处返回 null），不可能是 `]`，第一个 `]` 相同。 |
| 305 | delete-guard | `efcfdcca953f3807` | 维持 | `close = -1` 时 `slice(0)` 是 `rest`，而 `rest` 含 `[` 使 `trim()` 非空，仍走 `return null`。 |
| 305 | condition-false | `2fcbc29c7bc4b522` | 维持 | 同 305 delete-guard。 |
| 305 | comparison-boundary | `62b46341ff707fc4` | 维持 | `close` 从 `labelStart + 1 >= 2` 开始搜，不可能等于 0。 |
| 316 | arithmetic | `a2067f912bb4c0e0` | 维持 | `lines` 只在按行递增扫描时插入，Set 顺序已升序；`a + b` 对不同行恒正，稳定排序保持这个顺序。 |
| 355 | delete-guard | `2c5467ae3ef7a517` | 维持 | `openSubgraph` 唯一调用点传 `parseSubgraph` 的 string `id`，`id === null` 到不了。 |
| 355 | condition-false | `7de497ccdc7400f8` | 维持 | 同 355 delete-guard。 |
| 380 | delete-guard | `4503ee81c453761c` | 维持 | `stack.pop()` 为 `undefined` / `null` 时 `elements.get(id)` 是 `undefined`，`?.lines.add` 本来就是 no-op。 |
| 380 | condition-false | `264c63b3febe6245` | 维持 | 同 380 delete-guard。 |
| 380 | logical | `06828cd704e99a53` | 维持 | `id === undefined && id === null` 恒为 false，守卫永不执行；与删除等价。 |
| 437 | comparison-boundary | `1701db75720a5e8c` | 维持 | `parseFlowchart` 只在头行以 `flowchart` / `graph` 开头时调用，第一个 `;` 的下标 ≥5，不可能为 0。 |
| 443 | condition-true | `ed95af5b8d5a4972` | 维持 | `order` 里的 id 都在 `elements.set` 的同一步 push，之后没有删除，`elements.get` 必命中。 |
| 458 | condition-false | `4b7607664e347eb0` | 维持 | 语句已 `trim()`；别名捕获组必须有非空 `.+`，纯空白会在 trim 后失去捕获组，`trim()` 后不可能为空串。 |
| 495 | condition-false | `8a37703fcc5bdc07` | 维持 | 空语句在 `sequenceParticipants` 里两条正则都不匹配，返回 `[]`，与 `continue` 相同。 |
| 504 | condition-true | `ed95af5b8d5a4972` | 维持 | 同 443，`order` 的 id 都与 `elements.set` 同步，不会缺失。 |
| 550 | condition-false | `251ed890d878b214` | 维持 | 保留行尾 `\r` 时 `start` 的长度差相消，`end` 由 `trimEnd()` 去掉 `\r`，行内的元素定义范围不变。 |

### `src/core/session-inspect.ts`（9 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 142 | delete-guard | `d55ae2d744c286b8` | 维持 | `command === null` 时 `RegExp.exec/test` 把 `null` 转成字符串 `'null'`，R1 的 `sleep` 与 `gh pr checks` 都不匹配，仍返回原 `pollCount`。 |
| 142 | condition-false | `2f14f073158709a6` | 维持 | 同 142 delete-guard。 |
| 195 | delete-guard | `08ca482e6c0efd1a` | 维持 | R7 / R9 的 8 条正则对字符串 `'null'` 都不匹配，仍返回。 |
| 195 | condition-false | `96ada6d476d4c8fa` | 维持 | 同 195 delete-guard。 |
| 248 | arithmetic | `8981d0be657bf3d2` | 维持 | findings 按 `calls` 顺序追加（`order = index`），R8 最后（`order = calls.length`），数组已按 `order` 升序；不同 order 的加减同为正，稳定排序不换位。 |
| 248 | arithmetic | `a6d0b2987b222478` | 维持 | 同一次调用内的规则追加顺序是 `R1,R2,R3,R6,R7,R9,R10`，与 `RULE_ORDER` 同向；比较时左侧是后追加项，索引差与索引和同为正。 |
| 411 | nullish-fallback | `6bb4d714b870c4c4` | 维持 | hint 只由 R1 / R2 产生（R3、R6、R7、R8、R9、R10 都是 alert），`SESSION_HINT_TEXT` 同时有这两个键，回退值到不了。 |
| 433 | nullish-fallback | `9689144904a97cf3` | 维持 | `session` 不存在时 `session?.contextTokens` 是 `undefined`；`detectSessionPatterns` 的 `!== null` 虽然为真，但 `undefined >= number` 为 false，不产生 R8。 |
| 434 | nullish-fallback | `d69b5d2c6ac24cf1` | 维持 | 同 433，换 `contextWindow`。 |

### `src/core/text-anchor.ts`（4 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 182 | condition-true | `2f3be53c0da092c0` | 维持 | 相等 `createdAt` 从 0 变 1，跳过 `inputIndex` 平手；排序里左侧总是后插入的项，其 `inputIndex` 更大，原比较给正数，1 也是正数。 |
| 182 | condition-false | `c6450829e30451a8` | 维持 | `left > right` 从 1 变 0，仍是「非负」；稳定排序只按 `< 0` 分侧。 |
| 182 | comparison-boundary | `89c5a259700f01a8` | 维持 | 这是 `left > right` → `>=`；相等 `createdAt` 从 0 变 1，仍是非负一侧（`<` → `<=` 的变异已被已有用例杀死）。 |
| 200 | arithmetic | `052f003630aa1200` | 维持 | `inputIndex` 等于 `open` 数组下标；排序比较的左侧总是后插入项，`i + j` 对不同下标恒正，稳定排序保持输入顺序。 |

### `src/core/plan-observe.ts`（14 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 110 | comparison-boundary | `e4adc589a40191da` | 维持 | `overlap.start === mergedEnd` 时把相邻区间拆开扣，与合并后再扣的总和相同（随机区间穷举验证）。 |
| 114 | comparison-boundary | `7ba7b3614a63a147` | 维持 | `overlap.end === mergedEnd` 时赋值前后是同一个 end。 |
| 256 | delete-guard | `4e8a99a46aee294d` | 维持 | 记忆化只减少重复计算；`layerOf` 是纯递归，DAG 无环，结果相同。 |
| 256 | condition-false | `a45ce05621d67010` | 维持 | 同 256 delete-guard。 |
| 258 | nullish-fallback | `83e700063b562d5b` | 维持 | `taskPredecessors` 在末尾为 `tasks` 里每个任务 `set` 了键，`get` 不会返回 `undefined`。 |
| 261 | delete-call | `c90d478ad29b991e` | 维持 | 去掉 `layersByTaskId.set` 只去掉缓存写入，返回值仍是同一个 layer。 |
| 278 | nullish-fallback | `6b1fdb955ef41c13` | 维持 | `featureIdByTaskId` 只用 `tasks` 构造并覆盖全部任务；`featureIndex` 只对 `byLayer` 里的任务调用。 |
| 282 | nullish-fallback | `3c3e0e503e3134d4` | 维持 | `taskOrder` 覆盖全部任务。 |
| 282 | arithmetic | `18e500674a4dc7c4` | 维持 | 组内按 `taskOrder` 升序就是输入顺序；比较器左侧是后插入项，索引和与索引差同为正，稳定排序不换位。 |
| 282 | nullish-fallback | `391008e994b79940` | 维持 | 同 282 第一个 nullish；右操作数也覆盖全部任务。 |
| 291 | nullish-fallback | `08d6085dae3038a3` | 维持 | `orderByTaskId` 在 `byLayer` 的每组里为每个任务写入。 |
| 295 | nullish-fallback | `a8d04a2c8a9ad7e1` | 维持 | `predecessors` 覆盖全部任务。 |
| 452 | condition-false | `c881b4a3472fcdf2` | 维持 | `finishedAt` 为 null 时 `Date.parse(null)` 是 `NaN`，`NaN > x` 永远 false，`latest` 不被改写。 |
| 453 | comparison-boundary | `bc05408f29cc93ea` | 维持 | 相等时间戳赋的是同一个数值；返回值只用于 `activeMinutes` 的小数计算，不暴露字符串。 |

### `src/core/interjection.ts`（3 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 124 | comparison-boundary | `d31ff79bf89568e4` | 维持 | `seq` 由事件日志单调分配且唯一（`docs/protocol.md:64`），不存在 `event.seq === entry.seq`。 |
| 250 | condition-false | `2c8c7b49cc1f7632` | 维持 | `Map.get(undefined)` 返回 `undefined`；`snapshot.tasks` 的键是 `TaskId` 字符串。 |
| 299 | condition-true | `e12ac9d5c3b0a724` | 维持 | 只剩 `replan_requested` 会落到这里，其 `effect` 没有 `policyId`；每条 `Policy.policyId` 都是 string，`some` 为 false，仍只写 revoked。 |

### `src/core/studio-export.ts`（4 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 172 | comparison-boundary | `020d66fc66407b56` | **推翻** | `<` → `<=`：`assetLibrary(assets: Iterable<StudioAsset>)` 是公开入口，类型不保证 `assetId` 唯一；同 `assetId` 同 `createdAt` 的两条素材在相等键上返回 -1，顺序被翻转。用例：`studio-export-review.test.ts`。 |
| 172 | condition-true | `f5d8af64472ba866` | 维持 | `>` → `true`：相等 `assetId` 从 0 变 1；比较器没有第三键，0 与正数在稳定排序里同侧。 |
| 172 | condition-false | `14db0f3789bcc860` | 维持 | `>` → 0：大于键从 1 变 0，仍是非负；稳定排序只按 `< 0` 分侧。 |
| 172 | comparison-boundary | `57fcb3cec81208d4` | 维持 | `>` → `>=`：相等键从 0 变 1，仍是非负一侧。 |

### `src/core/scheduler.ts`（1 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 109 | comparison-boundary | `2941dd40632ec16b` | 维持 | 前一行 `if (start === end) return false` 已排除相等；`<` 与 `<=` 只在相等处不同。 |

### `src/core/runtime-view.ts`（26 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 70:15 | comparison-boundary | `b70ee9fbf1dde67c` | 维持 | `topics` 来自 `TopicDirectory.list()`；`MemoryTopicDirectory` 与 `FakeTopicDirectory` 都以 `topicId` 为 Map 键，列表里不会出现相等 id。 |
| 70:30 | condition-true | `2f3be53c0da092c0` | 维持 | 相等 `topicId` 不可达；不同 id 时 ±1 与原比较器同号。 |
| 70:30 | condition-false | `c6450829e30451a8` | **改判**（债务 → semantic-identity） | `left < right ? -1 : 0` 是严格的「小于」比较器；唯一消费方是 `Array#sort`，V8 只按 `< 0` 分侧。2~2000 个随机键、全相等键、两段升序归并输入都无顺序差异，原登记的「32 个元素以上归并没证明」不成立，也不该留成债务。 |
| 70:35 | comparison-boundary | `89c5a259700f01a8` | 维持 | 相等 `topicId` 不可达；`>` / `>=` 只在相等处不同。 |
| 78:21 | nullish-fallback | `abf99b7556b7a4d8` | 维持 | `split('\n')` 至少返回一个元素，`[0]` 永远是字符串，`?? ''` 用不到。 |
| 92:38 | comparison-boundary | `95da24517a859fa5` | 维持 | 事件 `seq` 单调且唯一；`>` / `>=` 只在相等处不同。 |
| 213:5 | delete-guard | `e5ad4485676d963f` | 维持 | `allTopicTasksEnded` 只在 `currentTaskId === null` 时被调用：没有在途 assignment，且 `firstUnendedTaskId` 返回 null 说明这些任务全部结束，`return false` 分支不可达。 |
| 213:9 | condition-false | `61f22c4008d59fcb` | 维持 | 同 213:5。 |
| 213:28 | logical | `ca7e714c7470e67b` | 维持 | 同 213:5（`task === undefined || ...` 两个条件都恒 false）。 |
| 213:82 | boolean-return-flip | `82359ee8aa4671f8` | 维持 | 同 213:5，`return false` 到不了。 |
| 243:9 | condition-false | `6046d8df6eec3ce4` | 维持 | 非 topic 来源的 `message.from` 没有 `topicId`，下一行 `from.topicId !== topicId` 会过滤掉，少这一条守卫结果相同。 |
| 245:38 | comparison-boundary | `95da24517a859fa5` | 维持 | `seq` 唯一，`>` / `>=` 只在相等处不同。 |
| 274:23 | condition-false | `5ae9867488d07e89` | 维持 | `currentTaskId` 为 null 时 `Map.get(null)` 也是 `undefined`，与三元 null 分支相同。 |
| 277:19 | condition-false | `7ec9b194534191e5` | 维持 | `sessionId` 为 null 时 `Map.get(null)` 也是 `undefined`。 |
| 319:20 | nullish-fallback | `8aecbab703f82dc1` | 维持 | `group` 由 `resolveTopicGroup` 产生，必是 `TOPIC_GROUPS` 成员，回退值到不了。 |
| 320:8 | nullish-fallback | `2ee2960704a57d16` | 维持 | 同 319:20。 |
| 340:22 | nullish-fallback | `01c53b3a0e2db042` | 维持 | `get` 返回 `undefined` 时 `undefined \|\| x` 与 `false \|\| x` 相同。 |
| 361:78 | comparison-boundary | `3d48fac9a6913078` | **推翻** | 两个待批准时间戳表示同一瞬间但写法不同（`...:00Z` / `...:00.000Z`）时，`<` 保留先出现者，`<=` 换成后出现者；`health.oldestApprovalSince` 直接暴露这个字符串。用例：`runtime-view-review.test.ts`。 |
| 379:101 | comparison-boundary | `8a802df06948dc0c` | 维持 | `topics` 的 `topicId` 唯一（同 70:15），相等 id 不可达；`<` / `<=` 只在相等处不同。 |
| 413:9 | condition-false | `b497ef371b04e5cb` | 维持 | 协议里只有 `assignment.dispatched` 载荷有 `route`；其他事件的 `event.payload.route` 是 undefined，下一行 `!== 'rotate'` 仍会 continue。 |
| 424:7 | condition-false | `f4db366b5dfb4230` | 维持 | `RuntimeView` 同一位置的左右值形状相同（都是数组或都是对象）；数组走记录分支时按数字下标比较，结果相同。 |
| 424:27 | logical | `b8e9d8d4a4c796a1` | 维持 | 同 424:7，类型上不会出现一边数组一边对象。 |
| 425:5 | delete-guard | `0234f9f86b13d934` | 维持 | 进入该分支时至少一边是数组；`RuntimeView` 类型下另一边也必是数组，混合守卫恒 false。 |
| 425:9 | condition-false | `5e9a874e5b46caf1` | 维持 | 同 425:5。 |
| 425:30 | logical | `99a15241c1d83f99` | 维持 | 同 425:5，两边都非数组不可达。 |
| 425:63 | boolean-return-flip | `82359ee8aa4671f8` | 维持 | 一边数组一边非数组在 `RuntimeView` 类型下不可达。 |

### `src/core/document.ts`（6 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 159:30 | condition-true | `2f3be53c0da092c0` | **改判**（债务 → semantic-identity） | 相等 `createdAt` 从 0 变 1；`compareText` 只被 `documentView` 的 `Array#sort` 消费，且它是最后一个键，0 与正数在稳定排序里同侧。2~2000 个随机键的复跑无差异，不该留成债务。 |
| 159:30 | condition-false | `c6450829e30451a8` | **改判**（债务 → semantic-identity） | `>` → 0：大于键从 1 变 0，仍是非负；没有后续键，稳定排序只按 `< 0` 分侧。 |
| 159:35 | comparison-boundary | `89c5a259700f01a8` | **改判**（债务 → semantic-identity） | `>` → `>=`：相等键从 0 变 1，仍是非负；没有第三键。 |
| 169:40 | nullish-fallback | `7c6f093c8da746da` | **推翻** | 去掉右操作数的 `?? 0` 后 `5 - undefined = NaN`，`NaN \|\| compareText` 会按 createdAt 重排，null 锚点不再恒排最前。用例：`document-review.test.ts`（anchor 为 null、createdAt 更晚的批注排在 line 5 批注前面）。 |
| 662:28 | logical | `027bced9d381dc0f` | 维持 | 同一份 `item.text` 里 `elementDefinitionRange` 返回 null 当且仅当 `map.elements` 没有该 id（`defineLine` 必落在行范围内），两个条件同真同假。 |
| 834:20 | condition-false | `5a7063ac61f28690` | 维持 | `baseText` 为 null 时 `JSON.parse(null)` 也得到 null，`parseCanvasScene(null)` 返回 null，与显式 null 分支相同。 |

### `src/core/canvas-scene.ts`（12 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 73:7 | condition-true | `d61b0da5a4c582a3` | 维持 | `isJsonValue` 的输入域只来自 `JSON.parse`，没有 null 以外的非 JSON 值；`value === null` 已在前一行处理。 |
| 75:7 | condition-true | `ee7d1e1233a654b1` | 维持 | 同上：JSON 数字有限，数组/对象递归也必为真。 |
| 79:26 | logical | `d845ce5a3cc3021b` | 维持 | 同上，非 record 的 function / symbol / undefined 到不了。 |
| 86:5 | delete-guard | `24adf71b3c98e899` | 维持 | `toJsonObject` 只接收 `JSON.parse` 的结果，字段都是 JSON 值，守卫不触发。 |
| 86:9 | condition-false | `11f0b2ccbcf882d4` | 维持 | 同 86:5。 |
| 99:5 | delete-guard | `24adf71b3c98e899` | 维持 | `toCanvasElement` 的字段同样来自 `JSON.parse`，守卫不触发。 |
| 99:9 | condition-false | `11f0b2ccbcf882d4` | 维持 | 同 99:5。 |
| 240:11 | condition-true | `bc01cf20a63207e2` | 维持 | `checkElementChanges` 要求删除的 element 存在且 version 匹配，`findIndex` 不会为 -1。 |
| 248:9 | condition-true | `951cd247627b6d06` | 维持 | 修改的 element 也必须存在且 version 匹配，`findIndex` 不会为 -1。 |
| 268:39 | nullish-fallback | `d86496c86b5c25a4` | 维持 | `emitMergedElements` 只把 `merged.get` 为 defined 的元素放进结果，undefined 与 null 都跳过。 |
| 269:41 | nullish-fallback | `d2dbc23f78a8b65e` | 维持 | 同 268:39。 |
| 280:21 | nullish-fallback | `a50e85bc87ce1d8d` | 维持 | 同 268:39；`resolved.element !== null` 时 undefined 会写进中间 Map，最终仍被 emit 跳过。 |

### `src/core/plan-store.ts`（5 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 74:30 | condition-true | `2f3be53c0da092c0` | **改判**（债务 → semantic-identity） | 唯一调用方 `importPlan` 的输入是 `validatePlanDraft` 已按 code + 完整 taskIds 排好序的问题加 `duplicate_id` 冲突；同首元素的 pivot 在字典序上更大，后续差异为正，返回 1 与原比较同侧。 |
| 74:30 | condition-false | `c6450829e30451a8` | **推翻** | `>` → 0 会让循环继续到后面的 taskIds；`[A1, Z1]` 与 `[B1, C1]` 这对已排序的 `scope_overlap` 会因 `C1 < Z1` 被翻转。用例：`plan-store-review.test.ts`，经公开的 `importPlan` 观察问题数组顺序。 |
| 74:35 | comparison-boundary | `89c5a259700f01a8` | **改判**（债务 → semantic-identity） | `>` → `>=`：相等元素从 0 变 1；调用方输入已按完整 taskIds 排序，同首元素时后续差异必为正数，1 与原比较同侧。 |
| 88:31 | comparison-boundary | `b3a68e0a4b17d3ee` | 维持 | 循环多跑一次时两边取到的都是 `undefined`，`compareText` 返回 0，与循环结束等价。 |
| 90:11 | condition-true | `04cb136b4ba3c501` | **改判**（债务 → semantic-identity） | 提前返回 0 只发生在首元素相等时；调用方输入已排序，后续差异必为正数，0 与正数在稳定排序里同侧，不改变输出。 |

### `src/core/router.ts`（8 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 82:10 | condition-true | `b22bb9ae0f5a1a59` | 维持 | `compareText` 只在 `right.score - left.score === 0` 时执行；榜首并列必为 ambiguous，非榜首并列不改变领先差，排序差异不可观察。 |
| 82:10 | condition-false | `ed93b29d0af986fe` | 维持 | 同 82:10 condition-true。 |
| 82:15 | comparison-boundary | `b70ee9fbf1dde67c` | 维持 | 候选先经 `knownTopics.has` 过滤，而 `knownTopics` 是 Map，topicId 互不相等；`<=` 只在相等处不同。 |
| 82:30 | condition-true | `2f3be53c0da092c0` | 维持 | 相等 topicId 不可达；不同 id 时 ±1 与原比较器同号。 |
| 82:30 | condition-false | `c6450829e30451a8` | 维持 | 同上，相等 id 不可达。 |
| 82:35 | comparison-boundary | `89c5a259700f01a8` | 维持 | 相等 topicId 不可达，`>` / `>=` 只在相等处不同。 |
| 96:3 | delete-guard | `23cd76e7f3193ca8` | 维持 | `scopesOverlap([], paths)` 返回 false（`paths.ts:25-27`），只读任务的短路可删。 |
| 96:7 | condition-false | `6ee592b0ed844235` | 维持 | 同 96:3。 |

### `src/core/approval-tracker.ts`（1 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 54:51 | comparison-boundary | `9aa104ad53538e42` | **推翻** | 两个挂起请求表示同一瞬间但 `at` 字符串写法不同时，`<` 保留先插入的字符串，`<=` 换成后插入的；`pendingApprovalSince` 直接返回该字符串。用例：`approval-tracker-review.test.ts`。 |

### `src/core/plan-propose.ts`（4 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 139:89 | comparison-boundary | `240658eaddf5587b` | 维持 | 相等元素只可能是 Feature 与 Task 用了同一个 id 字符串，数组里两个元素完全相同，排序结果与输出字符串不变。 |
| 139:100 | condition-true | `20a14e94a16e5e96` | 维持 | 相等 id 不可区分；`>` → `true` 只把等键返回值从 0 变成 1，输出仍是同一组字符串。 |
| 139:100 | condition-false | `315dd7ed7a4e0acb` | **改判**（债务 → semantic-identity） | `>` → 0 是严格的「小于」比较器，唯一消费方是 `Array#sort`，且没有第三键；随机数组复跑无顺序差异，不该留成债务。 |
| 139:102 | comparison-boundary | `a61d8aab80fe9ca5` | 维持 | `>=` 只在相等时不同，相等 id 在输出里不可区分。 |

### `src/core/merge-flow.ts`（1 条）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 154:56 | nullish-fallback | `19bb62cda1d88e56` | 维持 | 只有 `mergePermit` 返回 merge 才会走到这里，而 merge 的前提是 `head` 非 null 且非空串（`merge-permit.ts` 文件头二.1 的 `no_head`），回退值永不被使用。 |

## 新增用例

- `tests/core/diagram-map-review.test.ts`（1 条，对应 186 condition-false）
- `tests/core/studio-export-review.test.ts`（1 条，对应 172 comparison-boundary `020d66fc66407b56`）
- `tests/core/document-review.test.ts`（1 条，对应 169:40 nullish-fallback）
- `tests/core/runtime-view-review.test.ts`（1 条，对应 361:78 comparison-boundary）
- `tests/core/approval-tracker-review.test.ts`（1 条，对应 54:51 comparison-boundary）
- `tests/core/plan-store-review.test.ts`（1 条，对应 74:30 condition-false）

每条都用「备份源码 → 手工应用变异 → 跑单文件 → 还原并比对 sha256」确认过：`diagram-map` 那条在变异下不终止（运行器先判 timeout、复核后 killed，仍算检出），其余 5 条都断言失败；`plan-store` 那条经 `importPlan` 断言失败。

## 复跑账本

逐文件复跑命令（仓库根目录，并发 2；新增用例的目录用 `--no-cache-read` 强制重算基线选择）：

```bash
DSH_MUTATION_CACHE="$PWD/.dsh-cowork/cache" \
  node /Users/ray/Workspace/dsh-cowork/.dsh-cowork/claude-wt/v06-x/scripts/evidence/mutation.mjs \
  --root "$PWD" --files 'src/core/<文件>.ts' --tests 'tests/**/*.test.ts' --concurrency 2 --no-cache-read
```

| 文件 | 原登记 | 复跑 survived | 复跑 timeout | 账本 |
|---|---:|---:|---:|---|
| `diagram-map.ts` | 25 | 24 | 3 | `2026-12-13T10-15-04Z.json` |
| `session-inspect.ts` | 9 | 9 | 1 | `2026-12-13T10-20-32Z.json` |
| `text-anchor.ts` | 4 | 4 | 8 | `2026-12-13T10-22-59Z.json` |
| `plan-observe.ts` | 14 | 14 | 0 | `2026-12-13T10-28-47Z.json` |
| `interjection.ts` | 3 | 3 | 0 | `2026-12-13T10-30-00Z.json` |
| `studio-export.ts` | 4 | 3 | 0 | `2026-12-13T10-30-53Z.json` |
| `scheduler.ts` | 1 | 1 | 0 | `2026-12-13T10-33-47Z.json` |
| `runtime-view.ts` | 26 | 25 | 0 | `2026-12-13T10-38-41Z.json` |
| `document.ts` | 6 | 5 | 2 | `2026-12-13T10-36-20Z.json` |
| `canvas-scene.ts` | 12 | 12 | 0 | `2026-12-13T10-31-30Z.json` |
| `plan-store.ts` | 5 | 4 | 1 | `2026-12-13T10-11-31Z.json` |
| `router.ts` | 8 | 8 | 0 | `2026-12-13T10-00-49Z.json` |
| `approval-tracker.ts` | 1 | 0 | 0 | `2026-12-13T10-09-40Z.json` |
| `plan-propose.ts` | 4 | 4 | 0 | `2026-12-13T10-33-18Z.json` |
| `merge-flow.ts` | 1 | 1 | 0 | `2026-12-13T09-58-56Z.json` |

复核后登记等价 117 条 = 109 条维持 + 8 条改判；测试债务 0。

## 验证

- `src/` 与开工前逐字节一致：`git diff --exit-code -- src` 无输出；`tests/rules/` 与已有用例未改。
- `npm run check`：见「交付」里的输出尾部。
- 未发现实现与源码文件头规则不符的地方，未改 `src/core/`。
