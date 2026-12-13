# T-0075 等价登记复核（B：T-0072 / T-0073）

复核对象：`docs/handoff/mutation/T-0072.md`（68 条）与 `docs/handoff/mutation/T-0073.md`（78 条），共 146 条等价登记。方法：逐条对照当前源码手工应用变异，先找能让行为不同的输入；能找到的写进 `tests/core/<模块>-review.test.ts`，再手工应用同一变异确认用例失败、还原源码后通过。所有新增用例只断言文件头规则写明的行为。

## 结论摘要

| 结论 | 条数 |
|---|---:|
| 维持 | 129 |
| 推翻并写了用例 | 15 |
| 改判（指纹覆盖了不等价的第二站点） | 2 |
| **合计** | **146** |

推翻的 15 条分布在 5 个文件：plan-timeline 5、reconcile 1、plan-patch 1、plan-submit 2、project-memory 6。改判 2 条：plan-timeline 529 的同一指纹同时覆盖 292，plan-patch 173:50 的同一指纹同时覆盖 171 和 182；第二站点都能构造区分输入。`src/` 结束时与复核前逐字节一致（`git status --porcelain src/` 为空），未改已有用例，未动 `tests/rules/`，未提交 git。

复核用到的变异定位：用运行器的 `operators.mjs` 按 `(file, operator, fingerprint)` 找出全部站点和确切替换文本；单条变异用 `run-mutant` 临时写入源码、只跑对应 review 测试、随即写回原字节。

## 逐条结论

### `src/core/plan-timeline.ts`（21）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 94 | condition-true | `2f3be53c0da092c0` | 推翻并写了用例 | 把内层 `left > right` 改成 `true` 后，同 taskId、同 from 但输入顺序是 idle 在前、awaiting 在后时，比较器返回 1 而原实现按 kind 返回 -1。`planTimeline：同一任务同一刻的 awaiting 与 idle 按 kind 排序…` 在变异下失败。 |
| 94 | condition-false | `c6450829e30451a8` | 推翻并写了用例 | 不同 taskId 的 `compareText` 由 1 变 0 后，`compareSpans` 的 `if (byTask !== 0)` 不再返回，继续比较 kind，可能把 taskId 较大的 awaiting 排到较小者的 idle 前。`…同一刻不同 taskId 先按 taskId 排序…` 在变异下失败。 |
| 94 | comparison-boundary | `89c5a259700f01a8` | 推翻并写了用例 | 相等 taskId 时 `compareText` 由 0 变 1，`compareSpans` 跳过 kind 比较；与 condition-true 同一条输入即可区分。首条用例在变异下失败。 |
| 142 | delete-guard | `f67cd754ecc5ec3d` | 维持 | `payloads` 为空时删掉提前返回也只会 `append([])`：EventLog 契约为追加一批事件、空批返回空且不分配 seq，内存适配器不改任何状态，函数仍返回 0；不写事件、不推送。 |
| 142 | condition-false | `674932275e3f4811` | 维持 | 条件恒 false 与删 guard 相同：`append([])` 是空操作，循环不执行，返回 0；可观察的事件日志与返回值都不变。 |
| 178 | condition-true | `02509c803db7fe71` | 维持 | `byTask` 是 `compareText` 的结果，同 taskId 时本来就是 0，`if (true) return byTask` 返回 0，与不进入分支完全一致；不同 taskId 时仍返回 ±1。 |
| 179 | nullish-fallback | `c95996d345d04b72` | 维持 | `SPAN_KIND_RANK` 由 `TIMELINE_SPAN_KINDS` 全量构造，`TimelineSpan['kind']` 就是这三个字面量（span 也只由本模块用这些字面量创建），`get` 必命中，右值不可达。 |
| 180 | arithmetic | `15019cff356761a6` | 推翻并写了用例 | 同 from、同 taskId 时把 `rankL - rankR` 改成和：idle(2)+awaiting(1) 与 awaiting(1)+idle(2) 都为正，输入里 idle 在 awaiting 前时不再交换，输出违反 kind 顺序。首条用例在变异下失败。 |
| 180 | nullish-fallback | `d6bcbb57e6f2d6bf` | 维持 | 同 179：`SPAN_KIND_RANK` 覆盖全部 kind，`get(right.kind)` 不会 undefined。 |
| 186 | nullish-fallback | `063c90a9ead562ac` | 维持 | `LANE_KIND_RANK` 由 `LANE_SEGMENT_KINDS` 全量构造；lane segment 的 kind 只来自这些字面量或 `TimelineSpan` 的 blocked/awaiting，全部在表内。 |
| 187 | nullish-fallback | `e10667c5d453ed53` | 维持 | 同 186：右侧 `get` 必命中。 |
| 290 | condition-false | `c0873c19537d74fb` | 维持 | 去掉 continue 后两类输入仍不产生 span：sessionId 为 null 时 `session.observed.sessionId` 是字符串，永远不匹配，`assignment.progress` 只能收尾不能开启 idle；dispatchedAt 为 null 时 `start` 为 NaN，`isWithinWindow` 的时间比较恒 false。 |
| 290 | logical | `2d08ab643eed5fb5` | 维持 | `&&` 只会在两者都为 null 时跳过，与原实现相同；只一者为 null 时，上一条已证明 sessionId 为 null 没有 idle 起点、dispatchedAt 为 null 没有窗口，仍不产生 span。 |
| 466 | condition-false | `b4ead39294e11799` | 维持 | `delta === 0` 时 `bucket.tokens += 0` 不改变任何桶，后续也不读 delta；无事件、无返回值变化。 |
| 468 | condition-false | `47338ac99ca17519` | 维持 | 窗口外读数映射到负下标或 ≥ 桶数，`tokenBuckets[index]` 为 undefined，由下一行 `bucket !== undefined` 拦住，不会累加。 |
| 468 | logical | `d1cee97ae33da6b1` | 维持 | `&&` 只在两个越界条件同时成立时跳过（不可能）；只一边越界时下标仍越界，L470 的 guard 保持不动，结果相同。 |
| 468 | comparison-boundary | `03ab5c589fab7ee5` | 推翻并写了用例 | `at >= toTime` 改成 `>` 后，`at === to` 不再丢弃。若窗口长度不是桶宽的整数倍，`floor((to-from)/bucket)` 仍落在桶数组内；`window: {from:10, to:16, bucketMinutes:5}` 且 16 分有读数时，变异把增量加进第二个桶，原实现丢弃。用例 `…窗口右端恰好等于 to…` 在变异下失败。 |
| 470 | condition-true | `84a68ca198a204a6` | 维持 | 在 `bucketMinutes` 为正常正分钟的前提（本 API 的语义）下，L468 已保证 `at ∈ [from, to)`，桶循环覆盖到 `to`，`floor((at-from)/bucket)` 必在 `[0, 桶数)`，guard 不可为 false。附注：`bucketMinutes` 为 0、负数或 NaN 时该前提不成立，属输入校验缺口，本次未据此改判。 |
| 513 | condition-false | `9bc8e40ef54b7771` | 维持 | 紧接着的 `topicAssignments` 由 `dispatchedAt !== null` 过滤得到，循环里的同一检查不可达。 |
| 529 | condition-false | `d585e4fd53aecece` | 改判 | 529 站点本身等价：`releasedAt` 为 null 时 `at >= Infinity` 与 `at >= NaN` 都为 false，laneStateOf 匹配同一批事件，结束段仍取 `releasedAt`。但该指纹同时匹配 292（activity 窗口），那里 `isWithinWindow` 用 `time < end`：NaN 使所有事件都在窗口外，审批/空闲 span 全部消失。把变异应用到 292 时 `…releasedAt 为 null 时 assignment 窗口右端开放…` 用例失败，应用到 529 时通过，证明按指纹登记的等价不成立。 |
| 533 | condition-true | `6f6d2699fd606de8` | 维持 | assignment.sessionId 为 null 时进入循环，`laneStateOf` 用 `session.observed.sessionId !== null` 的字符串比较，全部返回 null，不推任何段，最后仍推 from=dispatchedAt 的 running 段，与原实现跳过循环的输出相同。 |

### `src/core/generated-docs.ts`（17）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 62 | comparison-boundary | `b70ee9fbf1dde67c` | 维持 | 排序比较器只在两个摘要的 `at` 相同时使用；docId 带 kind 前缀，plan/proposal/task 来自各 Map 的唯一键，handoff 来自 msgId。相等 docId 只在同一 msgId 重复出现时发生，此时排序键相同，规则未定义 tie 顺序，输出不变的部分（同一摘要）不可区分。 |
| 62 | condition-true | `2f3be53c0da092c0` | 维持 | 对不等的 docId，`left < right ? -1 : 1` 与三值比较同为 ±1；相等 docId 只出现在重复 msgId 且同 at 的场景，tie 顺序未定义。 |
| 62 | condition-false | `c6450829e30451a8` | 维持 | `left < right ? -1 : 0` 在排序里是「小于返回负、其余返回 0」的合法升序比较器：不同 docId 仍升序，相等 docId 返回 0，与原实现一致。 |
| 62 | comparison-boundary | `89c5a259700f01a8` | 维持 | 只在 docId 相等时有差别（0→1），同 62 第一行，tie 顺序未定义。 |
| 81 | nullish-fallback | `e53cd552e0e5699e` | 维持 | `contractAt` 的 `at` 为 null 时查 `projection.plans`；projection 由 plan.created/plan.patched 折叠而来，任务在投影里则其 planId 对应的计划必在 plans 里，且 `Plan.createdAt: IsoTime` 是字符串，最后的 `?? ''` 到不了。 |
| 124 | condition-false | `c83a80fead11206c` | 维持 | `message.taskId` 为 null 时走 `Map.get(null)`，返回 undefined，与三元短路得到的 undefined 相同；随后 `task?.planId` 仍为 null。 |
| 236 | comparison-boundary | `5c8ffdd18926bb90` | 维持 | `index <= events.length` 多跑一次时 `events[index]` 为 undefined，第一层循环里的 `event !== undefined &&` 会跳过（该 guard 在 L238，登记理由误写成 L242），`lastContainingIndex` 不变；第二层循环起点不变。 |
| 242 | condition-false | `84bd2a47b619cb68` | 维持 | 第二层循环的 index 从 `lastContainingIndex - 1` 递减到 0，恒在数组范围内，`events[index]` 不会是 undefined，guard 不可达。 |
| 263 | condition-false | `a5a69971781e9f51` | 维持 | plan 类摘要的 `planId` 由 `planSummary` 写成非 null 字符串，取 false 分支仍用同一个 planId 查同一份 projection.plans，命中同一个计划。 |
| 264 | delete-guard | `f6dfe730dcd08554` | 维持 | 摘要与计划来自同一份 projection：`generatedDocList` 从 `projection.plans` 生成 plan 摘要，`generatedDocView` 又用同一 projection 的 plans 查，计划必存在。 |
| 264 | condition-false | `c5248f2de110ae7c` | 维持 | 同 264 的 delete-guard：条件取 false 后仍用同一个存在的计划继续。 |
| 270 | delete-guard | `d1b51cf73ddce26b` | 维持 | patch 摘要由 `projection.proposals` 生成，`patchDocument` 用 docId 去掉前缀后的 proposalId 查同一张 Map，proposal 必存在。 |
| 270 | condition-false | `409f34456936bd86` | 维持 | 同上，取 false 分支仍命中同一个 proposal。 |
| 288 | delete-guard | `72d4d3678cb66ed5` | 维持 | contract 摘要由 `projection.tasks` 生成，`contractDocument` 用同一 docId 的任务 id 查同一张 Map，task 必存在。 |
| 288 | condition-false | `6297989a4799a9ab` | 维持 | 同上，取 false 分支仍命中同一个 task。 |
| 303 | delete-guard | `229d51f3a1c507a4` | 维持 | handoff 摘要只在存在带 handoff 的 `message.posted` 时加入；`handoffDocument` 扫同一组有序事件找同一个 msgId，handoff 必已定义。 |
| 303 | condition-false | `f53030faf0571e1b` | 维持 | 同上，取 false 分支仍命中同一个 handoff。 |

### `src/core/run-params.ts`（12）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 137 | nullish-fallback | `61ee19222d8d4c33` | 维持 | `blackoutWindowIssues` 只由 `validateRunParams` 在 `patch[key] !== undefined` 后调用，`patch.blackoutWindows ?? []` 的右值到不了；`null` 不在 `Partial<RunParams>` 的类型里。 |
| 164 | delete-guard | `cbe0ff45d3c303e6` | 维持 | `routerIssues` 只由 `validateRunParams` 在 `patch.router !== undefined` 后调用，`router === undefined` 不可达。 |
| 164 | condition-false | `1e9bf50b18a11750` | 维持 | 同 164 的 delete-guard：取 false 分支时 router 已定义，后续读 `router.model/effort` 与原实现相同。 |
| 173 | nullish-fallback | `65ec8b1f38984593` | 维持 | `autonomyIssues` 只由 `validateRunParams` 在 `patch.autonomy !== undefined` 后调用，`?? ''` 到不了；类型也不含 null。 |
| 179 | delete-guard | `ee2835e5f9627993` | 维持 | `budgetIssues` 只由 `validateRunParams` 在 `patch.budgets !== undefined` 后调用，guard 不可达。 |
| 179 | condition-false | `c995072dd5ab9dc9` | 维持 | 同 179 的 delete-guard：取 false 分支时 budgets 已定义。 |
| 199 | delete-guard | `4bd4537329c8b0e7` | 维持 | `deadlineIssues` 只由 `validateRunParams` 在 `patch.deadlines !== undefined` 后调用，guard 不可达。 |
| 199 | condition-false | `00605aa749d2b614` | 维持 | 同 199 的 delete-guard：取 false 分支时 deadlines 已定义。 |
| 215 | delete-guard | `4076120bd6294eae` | 维持 | `rotationIssues` 只由 `validateRunParams` 在 `patch.rotation !== undefined` 后调用，guard 不可达。 |
| 215 | condition-false | `3f779638e64f17b5` | 维持 | 同 215 的 delete-guard：取 false 分支时 rotation 已定义。 |
| 346 | delete-guard | `bc61de1093494a65` | 维持 | `notifyRunning` 的 planIds 来自 `snapshot.plans.keys()`，同一快照内 `snapshot.plans.get(planId)` 必命中，`fieldsFor` 收到 undefined 不可达。 |
| 346 | condition-false | `448d076390bf1661` | 维持 | 同上，取 false 分支时 plan 已存在。 |

### `src/core/activity.ts`（3）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 364 | condition-true | `ced8e5e23d6e9c72` | 维持 | `commit` 只在 `merged ? … : …` 的 true 分支被读：merged 为 false 时任意 commit 值都不参与文案；merged 为 true 且 note 为 null 时 `exec(null)` 不匹配返回 undefined；其余情况与原实现相同。 |
| 364 | logical | `c3a6b564f888518f` | 维持 | `||` 只在 merged 为真或 note 非 null 时进入 exec：merged 为 false 时 commit 不被读；merged 为 true、note 为 null 时 exec(null) 仍得 undefined；merged 为 true、note 非 null 时与原实现相同。 |
| 422 | nullish-fallback | `45938a9fb006a20c` | 维持 | `evidence` 是字符串，`split('\n')` 至少返回一个 string，`[0]` 是 string，`?.trim()` 返回 string（可为空串），不会是 null/undefined，`?? ''` 到不了。 |

### `src/core/document-tool.ts`（1）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 96 | condition-true | `6b1ec18b01c187e3` | 维持 | `item.taskId` 为 null 时 `plans.tasks.get(null)` 返回 undefined，`task === undefined` 使 feature 也 undefined；后面的 `caller.topicId !== null && feature !== undefined && …` 仍为 false，继续走批注权限判断，与原实现短路结果相同。 |

### `src/core/orchestrator.ts`（2）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 217 | delete-guard | `3c2e6fb4697b69de` | 维持 | `rotate` 路由只由 `routeTask` 产生：绑定分支的主题来自 `feature.topicId` 对应的 `topicById`，未绑定分支来自 `knownTopics`，两者都来自传给 `planDispatchRound` 的 `input.topics`；投递用的是同一 `runRound` 捕获的 `topicList`，投递期间没有删除操作，`existing` 必存在。 |
| 217 | condition-false | `cf4436f831d4d4c5` | 维持 | 同上，取 false 分支时 existing 已存在，后续 `existing.title` 与原实现相同。 |

### `src/core/policy-check.ts`（4）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 146 | condition-false | `3e69e162e892a354` | 维持 | `policyViolationsOf` 只收到 `activeAssignments` 的结果，而 `activeAssignments` 用 `isInFlight`（`state !== 'released' && sessionId !== null`）过滤，循环里的 `sessionId === null` 不可达。 |
| 191 | delete-guard | `09170b9c2983e5d3` | 维持 | `fresh` 为空时删掉提前返回，`writePolicyViolations([])` 循环零次、不写事件、不推送、返回 0；事件日志与返回值不变。 |
| 191 | condition-false | `1b8324ba4dd8e2f3` | 维持 | 条件恒 false 与删 guard 相同：空列表进入 `writePolicyViolations` 后不写事件并返回 0。 |
| 272 | nullish-fallback | `f642980174d81110` | 维持 | `policyTexts` 由同一批 plans 的 `policies` 构造；每个 violation 的 planId/policyId 都来自这些 policy，`${planId}:${policyId}` 必命中，`?? fallback` 到不了。 |

### `src/core/reconcile.ts`（5）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 123 | condition-true | `12f5ed6c80ee427b` | 推翻并写了用例 | 该指纹同时匹配 115（status_query）和 123（resend_policies）。`watchdogLedger` 是导出函数并把 `injections` 原样放进返回值；文件头明确要求只收 sessionId 非 null 的信号。sessionId 为 null 的 status_query / resend_policies 在变异下会多出 `{sessionId: null, at}`，`watchdogLedger：sessionId 为 null 的 … 不进 injections` 失败。两个站点都验过。 |
| 199 | condition-false | `e69caa251b3db352` | 维持 | `gapSeconds` 只用于 `resumed`；`lastTickAt` 为 null 时 `resumed` 由 `input.lastTickAt === null || …` 短路为 true，Infinity 还是 NaN 都不改变结果，也不被返回。 |
| 249 | nullish-fallback | `c4edc02884a6a5cd` | 维持 | `evaluateLeases` 里 action `alert` 只在 `approvalPendingFinding`（kind approval_pending）和 `overrunFinding`（kind overrun）出现；`ALERT_LABELS` 恰好有这两个键，回退值到不了。 |
| 465 | delete-guard | `e77e6969154abc45` | 维持 | `resend_policies` finding 由同一快照里的任务/计划产生；`promptFinding` 收到的 plans 是同一张 Map，task 的 planId 必命中，`plan === undefined` 不可达。 |
| 465 | condition-false | `b2d7710481914a2d` | 维持 | 同上，取 false 分支时 plan 已存在，后续读 `policiesRev/policies` 与原实现相同。 |

### `src/core/plan-projection.ts`（3）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 361 | boolean-return-flip | `ff2d76afbd88500b` | 维持 | 该指纹匹配 18 个 `return true`，全部在 `fold*` 函数里；`foldEvent` 对每个分支只调用、丢弃返回值，`fold*` 的 `: true` 只为穷尽性检查（缺 case 时编译报错），运行时不读返回值。三个登记行都在这个集合里。 |
| 372 | boolean-return-flip | `ff2d76afbd88500b` | 维持 | 同 361：所有 18 个站点返回值都被丢弃。 |
| 527 | boolean-return-flip | `ff2d76afbd88500b` | 维持 | 同 361：所有 18 个站点返回值都被丢弃。 |

### `src/core/bus.ts`（7）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 153:9 | condition-false | `7d05f83aed2ad295` | 维持 | dedupeKey 为 null 的项即使进入 `latestByKey`（键 null），survivors 的 `item.dedupeKey === null || …` 仍保留它；非 null key 的 latest 查询不会读 null 槽，superseded 也不变。 |
| 175:17 | arithmetic | `db6f0a47e7aa4e65` | 维持 | `index` 是 survivors 的输入下标，按数组顺序递增。排序只在 priority 与 createdAt 都相等时到达该比较器：`a.index - b.index` 与 `a.index + b.index` 对「后一条 vs 前一条」都返回正，稳定排序保持输入顺序。用 3–200 条同键项在 V8 上实测，两种比较器输出一致。 |
| 184:3 | delete-guard | `056b64ebc25e0c0a` | 维持 | `remaining.length === 0` 已提前返回，走到 `mostRecentCreatedAt` 时列表非空；`PendingWake.createdAt: IsoTime` 是字符串，picked 不会保持 null。 |
| 184:7 | condition-false | `89df3208ac74c9db` | 维持 | 同上：`earliestRemaining === null` 在非空列表上不可达。 |
| 212:9 | condition-true | `49957651fdcf6623` | 维持 | `mostRecentCreatedAt` 在本模块只有两处调用（L183、L193），都以 `'earliest'` 传入；`'latest'` 分支没有调用方。 |
| 212:37 | comparison-boundary | `d6d6a2bcbb6dba83` | 维持 | `diff === 0` 表示两个 createdAt 字符串解析成同一时刻；比较器返回的是 `item.createdAt`，相等时取哪一条都返回同一个 ISO 字符串。 |
| 212:48 | comparison-boundary | `a958be66db79a742` | 维持 | `'latest'` 分支没有调用方；即便有，`diff === 0` 时取后一条仍返回相同的 ISO 字符串。 |

### `src/core/dispatch-round.ts`（1）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 104:9 | condition-true | `746b013b5dce42cd` | 维持 | 变异改为永远 push 新的运行态项。`router` 用 `runtime.map(...)` 建 Map（router.ts:196），同 topicId 的重复项后者覆盖；新 push 的项在数组末尾且 running=true，覆盖旧项，路由决定不变。本轮内后续 `markBusy` 也继续以最后一项为准。 |

### `src/core/inbox-resolve.ts`（5）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 173:9 | condition-false | `58f2666b297771ea` | 维持 | `approvePlan` 的 steps 只可能是 `draft→approved` 与 `approved→active`；`PLAN_TRANSITIONS` 对 draft 含 approved、对 approved 含 active（src/protocol/plan-state.ts:7-8），`!includes` 恒 false。 |
| 183:9 | condition-false | `898f9b459423b027` | 维持 | `TASK_TRANSITIONS.blocked` 含 `running`（src/protocol/task-state.ts:36），`canTransition('blocked','running')` 恒 true。 |
| 250:7 | condition-false | `1fd7f407f579c313` | 维持 | `TASK_TRANSITIONS.suspect` 含 `running`（src/protocol/task-state.ts:37），`canTransition('suspect','running')` 恒 true。 |
| 322:20 | condition-false | `c0b826166ba8727d` | 维持 | `item.taskId` 为 null 时 `snapshot.tasks.get(null)` 返回 undefined，与三元短路结果相同，task 仍 undefined，后续 `liveAssignment` 仍跳过。 |
| 324:20 | condition-false | `b4a45d11d0834654` | 维持 | 同 322：`snapshot.plans.get(null)` 返回 undefined，plan 仍 undefined。 |

### `src/core/notifications.ts`（3）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 47:69 | comparison-boundary | `996cebea04a13689` | 维持 | `>`→`>=` 只在 `upToSeq` 恰等于当前最大值时有差别，此时赋值仍是同一个数值，`readUpToSeq` 不变。 |
| 145:21 | nullish-fallback | `60195ebac0ac1e47` | 维持 | feature 缺失时 topicId 变 undefined；`topicTitles` 的键是 TopicId 字符串，`get(undefined)` 返回 undefined，随后仍回退到 `${taskId} ${task.title}`，输出相同。 |
| 146:9 | condition-true | `de977a01e61bb5b1` | 维持 | topicId 为 null 时进入分支，`topicTitles.get(null)` 返回 undefined，仍回退到任务标题，输出相同。 |

### `src/core/plan-patch.ts`（29）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 139:30 | condition-true | `2f3be53c0da092c0` | 维持 | `compareText` 只在排序和「不同就立即返回」的 guard 里用。对不等的 id，`-1/1` 与三值比较一致；相等 id 只出现在 tie（重复 id、同首元素），同码多任务问题来自 `validatePlanDraft` 且已按完整 taskIds 排序，plan-patch 自己的问题 taskIds 长度 ≤1，返回 1 不会改动已正确顺序。 |
| 139:30 | condition-false | `c6450829e30451a8` | 维持 | `left < right ? -1 : 0` 是合法的升序「小于」比较器：小于返回负，其余返回 0；不同 id 仍升序，相等 id 返回 0 与原实现相同。 |
| 139:35 | comparison-boundary | `89c5a259700f01a8` | 维持 | `>`→`>=` 只在 id 相等时有差别，即 tie；同码同首元素的多任务问题已由上游 validatePlanDraft 排好，返回 1 不改变已正确的相对顺序。 |
| 147:20 | condition-false | `5f5267c86f592959` | 维持 | `makeIssue` 的调用点只传 error code：stale_rev、plan_closed、unknown_task、task_locked、duplicate_id、cancelled_dependency；warning 三元条件恒 false，取 false 分支仍得 `severity: 'error'`。 |
| 147:44 | logical | `b3b29e430ccedeb4` | 维持 | 同上：调用域只有 error code，前两个比较恒 false，`&&` 仍得 false，severity 仍 error。 |
| 147:72 | logical | `5ae383867fc61676` | 维持 | 同上：整条 `||` 链在调用域内恒 false，改 `&&` 结果仍 false。 |
| 159:22 | nullish-fallback | `bc5b95a311a5a76a` | 维持 | 右项为空列表时 rightFirst 变 undefined；`compareText(any, undefined)` 为 0，跳过首元素后比较长度：左侧非空/右侧空得正，左侧空/右侧非空得负，两侧空得 0，与用 `''` 的结果同号。 |
| 160:3 | delete-guard | `35c243df6b85bfad` | 维持 | 删掉首元素捷径后循环从 index 0 开始，第一次比较的就是同一对首元素，随后逻辑与原 guard 之后相同。 |
| 160:7 | condition-true | `64c7e57a5bbf7154` | 维持 | 首元素相等时直接返回 0，跳过长度差。同码多任务问题来自已排序的 validatePlanDraft，首元素相等即完整列表已按同一顺序排好；plan-patch 自己的问题 taskIds 长度 ≤1，长度差本来为 0。 |
| 160:7 | condition-false | `3d27ddecbbf459ae` | 维持 | 跳过 guard 后进入循环，index 0 再比一次，结果与走 guard 相同；循环结束的长度差也照旧。 |
| 160:17 | equality-negation | `c1d8b6a38a266481` | 维持 | `!==`→`===` 在首元素相等时立即返回 0，和 condition-true 同理，依赖上游已排序；首元素不等时跳过 guard 进入循环，index 0 再比一次，结果不变。 |
| 162:23 | condition-false | `c0bc8708995777ae` | 维持 | 循环只在首元素相等时进入；同码问题的列表长度固定（scope_overlap 2，单任务/空列表 1/0，cycle 单条），共享前缀相同即长度相同，长度差为 0，跳过循环不改结果。 |
| 162:29 | comparison-boundary | `b3a68e0a4b17d3ee` | 维持 | `<`→`<=` 多跑 index=length；此时一侧或两侧为 undefined，`compareText(undefined, x)` 的比较都为 false 返回 0，不提前返回，最终长度差不变。 |
| 164:5 | delete-guard | `e53ef3526e449408` | 维持 | 去掉 `compared !== 0` 提前返回后继续扫完共享前缀；共享位置都相等时最终返回长度差，与提前返回 0 只在长度不同时有差别，而同码列表长度一致（见 162 行）。 |
| 164:9 | condition-true | `04cb136b4ba3c501` | 维持 | 第一次比较相等就返回 0；首元素相等时同码列表已由上游排好且长度一致，返回 0 不改变顺序。 |
| 164:9 | condition-false | `050f55454d837b18` | 维持 | 永不提前返回，扫完共享前缀后返回长度差；同码列表长度一致，结果为 0，与首元素相等时立即返回 0 相同。 |
| 164:18 | equality-negation | `6a92fcc8ec990703` | 维持 | `!==`→`===` 在相等时返回 0，和 condition-true 同理；不相等时跳过继续，最终长度差为 0（同码列表长度一致），顺序由上游保证。 |
| 166:30 | arithmetic | `6647bd95fd80a607` | 维持 | 长度差分支只在共享前缀全部相等时到达；同码列表长度一致（scope_overlap 2，单任务/空列表 1/0，cycle 单条），差为 0。改成和后，只在两个完全相同的列表之间产生非 0 tie，它们不可区分且顺序未定义。 |
| 171:32 | logical | `fe5e0fe46f2f9877` | 维持 | 前两个 typeof 用 `&&` 连接后，一侧对象、一侧原始值的组合仍会在后面的数组/类型检查返回 false；两侧都原始值仍由任一 typeof 拦截；两侧都对象则继续到 null 检查，结果与原实现相同。 |
| 171:61 | logical | `5e4b1db6702c8ae4` | 维持 | 改的是第三个 `||`（`left === null` 前）。只有在 left 为 null 且 right 非 null 时才可能不同；TaskContract 的叶子没有 null，且两侧都 null 已被 `left === right` 提前返回，有效取值域到不了。 |
| 171:78 | logical | `934820764de1e027` | 维持 | 最后一个 `||` 改成 `&&` 只影响「恰好一侧为 null」；TaskContract 无 null 叶子，两侧都 null 由 `left === right` 提前返回，有效域到不了。 |
| 173:3 | delete-guard | `8faa8e07e7785f73` | 维持 | `deepEqual` 的左右值来自 TaskContract 同名叶子，类型相同（数组对数组、对象对对象）；数组/对象类型不匹配分支在有效取值域内到不了。 |
| 173:7 | condition-false | `1ce70ca963c2281c` | 维持 | 同上：`leftArray !== Array.isArray(right)` 在有效取值域恒 false。 |
| 173:50 | boolean-return-flip | `82359ee8aa4671f8` | 改判 | 该指纹同时匹配 171、173、182 三个 `return false`。173（数组/对象类型不匹配）在有效取值域内不可达，但 171（原始值类型 guard）和 182（键数不同）都可达：翻 171 后 `deepEqual` 对不同的字符串/数字返回 true；翻 182 后两个键数不同的对象返回 true（例如 `estimate` 少一个可选 `minutes`）。`…updateContract 只有 objective 变了…` 在 171 变异下失败，`…estimate 少一个可选键…` 在 182 变异下失败，173 变异三条都通过。按指纹登记的等价不成立。 |
| 174:7 | condition-false | `81959487097f8f2c` | 维持 | 数组在有效域是密集的 string 数组；走对象分支时 `Object.keys` 就是 0..n-1，键数比较等长于数组长度，逐键比较等价于 `a.every`，结果相同。 |
| 286:3 | delete-call | `be6fe40537f28416` | 推翻并写了用例 | 同一补丁里第二次 append 相同 Feature 时，原实现靠 `featureIds` 当场报 `duplicate_id`「Feature id 已存在：F2」；删掉 add 后两个 Feature 都进入草稿，改由 `validatePlanDraft` 报「Feature id 重复 2 次：F2」。最终都拒绝，但 issues 的 message 不同，是公开返回值。`planPatch：同一补丁内重复 Feature 仍报补丁自己的 duplicate_id 文案` 失败。 |
| 306:7 | condition-true | `b4a6b9e9135d9628` | 维持 | `changedOriginalIds` 在 `collectPostPatchIssues` 里只用于和 `newTaskIds` 求并集（新增 id 已在 newTaskIds 里），在 `buildResultTasks` 里只遍历 `input.tasks`（新 id 不在其中）；多加入新任务 id 不改变任何输出。 |
| 323:9 | condition-false | `268250ffcb5d537a` | 维持 | `replaceDependencies` 只在任务依赖命中被替换 id 时进入；替换 id 是 split/merge 新建的 id，`duplicateIntoIds` 已排除与已有 id 相同的情况，所以替换后的列表必与原列表不同，`sameList` 恒 false。 |
| 429:9 | condition-true | `a3dc95f4957dfe29` | 维持 | 前面的 `checkMergeTargets` 已确认 `op.taskIds` 每个都在 `taskIndex` 里（否则返回 true 跳过整个操作），循环里 `index !== undefined` 恒 true。 |

### `src/core/plan-submit.ts`（2）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 433:96 | nullish-fallback | `8240cad0a77dba36` | 推翻并写了用例 | `handlePlanSubmit` 的参数类型是导出的 `PatchCommands`，其 `SubmitPatchResult.rev` 类型为 `number \| null`，并非判别联合；一个符合接口的实现可以返回 `status: 'applied', rev: null`。此时原实现摘要为 `补丁已应用：rev `，变异为 `补丁已应用：rev null`。`handlePlanSubmit：applied 但 rev 为 null…` 在变异下失败。 |
| 440:14 | nullish-fallback | `834d73c96cc9868d` | 推翻并写了用例 | 同 433：`proposalId` 类型为 `string \| null`，`status: 'proposed'` 不排除 null。原摘要 `补丁待批准（），已进收件箱`，变异 `补丁待批准（null），已进收件箱`；用例在变异下失败。 |

### `src/core/plan-tool.ts`（2）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 202:65 | comparison-boundary | `54a77ce417662898` | 维持 | `left.createdAt < right.createdAt` 所在的三元只在 `left.createdAt !== right.createdAt` 为真时求值，两边必不相等，`<` 与 `<=` 同值。 |
| 203:22 | comparison-boundary | `5c5b5a495e362dc6` | 维持 | planId 是 `projection.plans` 的 Map 键，两个不同计划不会相等；`<` 与 `<=` 只在相等时有差别，不可达。 |

### `src/core/plan-validate.ts`（6）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 49:30 | condition-false | `c6450829e30451a8` | 维持 | `compareText` 只用于 `sortedTaskIds` 和 `compareIssues` 的排序/立即返回 guard。`left < right ? -1 : 0` 是合法的升序「小于」比较器：小于返回负、其余返回 0；不同 id 仍升序，相等 id 返回 0 与原实现一致。 |
| 59:22 | nullish-fallback | `bc5b95a311a5a76a` | 维持 | 空 taskIds 使 rightFirst 变 undefined；`compareText(any, undefined)` 为 0，随后按长度差：左非空/右空正，左空/右非空负，都空 0，与 `''` 同号。 |
| 60:3 | delete-guard | `35c243df6b85bfad` | 维持 | 删掉首元素捷径后循环从 index 0 开始，先比较同一对首元素，之后逻辑与省略 guard 前完全相同。 |
| 60:7 | condition-false | `3d27ddecbbf459ae` | 维持 | 跳过 guard 进入循环，index 0 再比一次，结果相同。 |
| 62:29 | comparison-boundary | `b3a68e0a4b17d3ee` | 维持 | `<`→`<=` 多跑 index=length；一侧或两侧为 undefined，`compareText` 的比较都为 false 返回 0，不提前返回，长度差分支照旧。 |
| 66:30 | arithmetic | `6647bd95fd80a607` | 维持 | 长度差分支只在共享前缀全部相等时到达；同码问题列表长度一致（scope_overlap 2，单任务/空列表 1/0，cycle 单条），差为 0；改成和后只在两个完全相同的列表间产生 tie，它们不可区分。 |

### `src/core/project-memory.ts`（17）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 95:56 | arithmetic | `901531e3530cae06` | 维持 | `foldConventions` 的输入总是按 seq 升序：`projectMemoryView` 在入口排序，`removeConvention` 读 EventLog（端口约定 `read()` 按 seq 升序）。对已升序的索引序列，`a.seq + b.seq` 与 `a.seq - b.seq` 在稳定排序下保持原序；实测 3–200 条同键项结果一致。 |
| 99:9 | condition-true | `1ace1dc59ddede16` | 维持 | add 事件（added 非 null）的 `removedConventionId` 为 null，`Map.delete(null)` 是空操作；removal 事件 removed 非 null，原实现和变异都执行 delete，结果相同。 |
| 107:3 | delete-guard | `5d8b7bb28879083d` | 推翻并写了用例 | `resendRev` 的入参是 protocol 里的 `watchdog.signal.payload.key: string`，类型不保证含 `@`；文件头写明解析不出为 0。删除 guard 后 key `'5'` 被 `parseInt` 成 5，补发版本从 0 变 5。`projectMemoryView：补发 key 没有 @ 时按 0 计…` 失败。 |
| 107:7 | condition-false | `63013f3092c8d977` | 推翻并写了用例 | 同 107 的 delete-guard：条件恒 false 后 `'5'` 同样被解析成 5，delivered 由 0 变 1。同一用例失败。 |
| 107:10 | comparison-boundary | `a024469257e91018` | 推翻并写了用例 | `at < 0`→`<=` 后，`@` 位于下标 0 的 key（如 `'@5'`）本应取 5，变异提前返回 0，delivered 由 1 变 0。`…key 以 @ 开头时…` 失败。 |
| 109:10 | condition-true | `f1ca5414dd797a2b` | 推翻并写了用例 | `Number.isFinite(rev)` 恒 true 后，后缀非整数（如 `'@oops'`）的 `parseInt` 得到 NaN 而不是回退 0；`Math.max(0, NaN)` 为 NaN，rev=0 时 delivered 从 1 变 0。`…后缀不是整数时…` 失败。 |
| 130:7 | condition-true | `b54ea80774b53b64` | 推翻并写了用例 | `key` 是普通字符串，非 resend_policies 的信号也可以带 `@` 后缀；条件恒 true 后 `alert:X1@5` 被写成补发版本 5，delivered 从 0 变 1。`…非 resend_policies 的信号不参与…` 失败。 |
| 130:38 | logical | `72f4870c38e93228` | 推翻并写了用例 | 同 130 的 condition-true：`||` 后只要 assignmentId 非 null 就记录，非 resend 信号同样把 5 写进补发版本；同一用例失败。 |
| 133:7 | condition-true | `2e5b195741ce56df` | 维持 | `policyId` 为 undefined 时只会写入 `violations` 的 undefined 键；`ruleViewOf` 用 `policy.policyId`（string）查询，永远读不到该键，规则视图不变。 |
| 147:9 | condition-true | `7a1dfc24f425449c` | 维持 | 非 policy_added 的插话没有 `policyId`，写入的是 undefined 键；`ruleViewOf` 只用 string policyId 查 `interjectionByPolicy`，读不到该键，输出不变。 |
| 198:14 | nullish-fallback | `4a8bf956fc30f33b` | 维持 | `inFlight` 由 `planTasks.has(a.taskId) && …` 过滤，`planTasks.get(a.taskId)` 必命中，`?.contract.policiesRev` 不会 undefined，`?? 0` 到不了。 |
| 249:84 | equality-negation | `ac88b2f05a39cc29` | 维持 | `observePlan` 的正文只用 plan/tasks/assignments/suspensions；`features` 参数没有被读取（L460 起），过滤条件取反只改变一个未使用的数组。 |
| 364:12 | comparison-boundary | `6adb991acbad0a7f` | 维持 | `compare` 只用于 rules 和 conventions 的排序。conventionId 在 Map 值里唯一；policyId 跨计划可能相同，但只有 createdAt 也相同时才到相等分支，此时排序键相同，规则未定义 tie 顺序，`<`/`<=` 无规范内差别。 |
| 364:23 | condition-true | `9158ebeb9322cc2a` | 维持 | 对不等的 id，`a < b ? -1 : 1` 与三值比较一致；相等 id 只产生 tie，顺序未定义。 |
| 364:23 | condition-false | `51c2faee95629336` | 维持 | `a < b ? -1 : 0` 是合法升序「小于」比较器；不等 id 仍升序，相等 id 返回 0，与原实现一致。 |
| 364:25 | comparison-boundary | `9051612e6ffa8194` | 维持 | `>`→`>=` 只在 id 相等时有差别，即 tie；排序键相同，规则未定义该顺序。 |
| 415:94 | comparison-boundary | `8218aafc4c8c3df6` | 维持 | 该条件只在两个计划的 updatedAt 相等时求值；candidate.planId 与 plan.planId 是不同的 Map 键，不会相等，`>` 与 `>=` 同值。 |

### `src/core/studio.ts`（6）

| 行 | 算子 | 指纹 | 结论 | 依据 |
|---:|---|---|---|---|
| 160:44 | comparison-boundary | `52e44130486a803c` | 维持 | 外层 `if (left.at !== right.at)` 已保证进入比较器时 at 不相等，`<` 与 `<=` 同值。 |
| 163:23 | comparison-boundary | `a2a9a00b1e85163b` | 维持 | entryId 带类别前缀且各类内部来自唯一键（决策/文档/消息 id），不同 entry 的 entryId 不相等；`<` 与 `<=` 只在相等时有差别。 |
| 163:46 | condition-true | `54d23c8dca202fab` | 维持 | 对不等的 entryId，`left < right ? -1 : 1` 与三值比较一致；相等 entryId 只可能是同一实体，tie 顺序未定义。 |
| 163:46 | condition-false | `49baef1f98e97777` | 维持 | `left < right ? -1 : 0` 是合法升序「小于」比较器；不等 entryId 仍升序，相等返回 0 与原实现一致。 |
| 163:59 | comparison-boundary | `b8bc3442cd6d427b` | 维持 | `>`→`>=` 只在 entryId 相等时有差别，即 tie；规则未定义 tie 顺序。 |
| 386:9 | condition-false | `aabd484f4081b2ba` | 维持 | `documentEntries` 遍历 `documents.items.values()`，`documentView(documents, item.documentId)` 对同一张 Map 查询同一个 id，只有 `items.get` 为 undefined 才返回 null；遍历中的当前元素必在 Map 里，view 不会为 null。 |

## 新增/修改的测试

- `tests/core/plan-timeline-review.test.ts`：4 条，覆盖同刻 kind 排序（输入顺序被打乱）、跨 taskId 的 kind 干扰、token 窗口右端边界、`releasedAt` 为 null 的开放窗口。
- `tests/core/reconcile-review.test.ts`：1 条，覆盖 `watchdogLedger` 对 null sessionId 的注入过滤。
- `tests/core/plan-patch-review.test.ts`：3 条，覆盖 `deepEqual` 对叶子值和键数的区分、同补丁重复 Feature 的错误文案。
- `tests/core/plan-submit-review.test.ts`：2 条，覆盖 `PatchCommands` 返回 null rev/proposalId 时的摘要回退。
- `tests/core/project-memory-review.test.ts`：4 条，覆盖 `resendRev` 对无 `@`、`@` 开头、非整数后缀的 key，以及非 resend 信号不参与补发版本。

## 变异验证记录（手工应用后还原源码）

| 文件:行:列 | 算子 | 失败用例 |
|---|---|---|
| `plan-timeline.ts:94:30` | condition-true | `planTimeline：同一任务同一刻的 awaiting 与 idle 按 kind 排序…` |
| `plan-timeline.ts:94:30` | condition-false | `planTimeline：同一刻不同 taskId 先按 taskId 排序…` |
| `plan-timeline.ts:94:35` | comparison-boundary | `planTimeline：同一任务同一刻的 awaiting 与 idle 按 kind 排序…` |
| `plan-timeline.ts:180:5` | arithmetic | `planTimeline：同一任务同一刻的 awaiting 与 idle 按 kind 排序…` |
| `plan-timeline.ts:468:29` | comparison-boundary | `planTimeline：窗口右端恰好等于 to 的 token 增量丢弃` |
| `plan-timeline.ts:292:17` | condition-false | `planTimeline：releasedAt 为 null 时 assignment 窗口右端开放…`（529:15 同指纹应用后 4 条全过） |
| `reconcile.ts:115:7` / `123:7` | condition-true | `watchdogLedger：sessionId 为 null 的 … 不进 injections` |
| `plan-patch.ts:171:104` | boolean-return-flip | `planPatch：updateContract 只有 objective 变了也要标记任务变化` |
| `plan-patch.ts:182:53` | boolean-return-flip | `planPatch：estimate 少一个可选键也要标记任务变化`（173:50 应用后 3 条全过） |
| `plan-patch.ts:286:3` | delete-call | `planPatch：同一补丁内重复 Feature 仍报补丁自己的 duplicate_id 文案` |
| `plan-submit.ts:433:96` | nullish-fallback | `handlePlanSubmit：applied 但 rev 为 null…` |
| `plan-submit.ts:440:14` | nullish-fallback | `handlePlanSubmit：proposed 但 proposalId 为 null…` |
| `project-memory.ts:107:3` / `107:7` | delete-guard / condition-false | `projectMemoryView：补发 key 没有 @ 时按 0 计…` |
| `project-memory.ts:107:10` | comparison-boundary | `projectMemoryView：补发 key 以 @ 开头时…` |
| `project-memory.ts:109:10` | condition-true | `projectMemoryView：补发 key 后缀不是整数时…` |
| `project-memory.ts:130:7` / `130:38` | condition-true / logical | `projectMemoryView：非 resend_policies 的信号不参与…` |

每次运行后 `src/` 都由复核前保存的原字节写回；`git status --porcelain src/` 为空。

## 发现但未改代码的问题

- `generated-docs.ts:236` 的登记理由把第一层循环的 undefined guard 写成 L242；实际守住它的是 L238，结论仍成立。属文字错误，不改代码。
- `plan-timeline.ts:470` 的 `bucket !== undefined` 只在 `bucketMinutes` 为正时被 L468 保证；`bucketMinutes` 为 NaN/0/负数时没有输入校验（0 和负数还会让桶循环不终止）。本次没有据此改判，建议后续在 `planTimeline` 入口校验正数。
- `plan-submit.ts` 的 `SubmitPatchResult` 不是判别联合，`rev`/`proposalId` 在 `applied`/`proposed` 下仍可为 null；本单据此把两条登记改判。若要恢复等价，应把类型收紧成判别联合，而不是只靠 `createPatchCommands` 的约定。
