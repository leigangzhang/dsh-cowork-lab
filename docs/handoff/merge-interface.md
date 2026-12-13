# lab 合并流程与 dsh-cowork T2、T6 的接口（V0.6 §4.5 第 8 项）

对照 `src/core/merge-flow.ts`、`merge-permit.ts`、`MergeHost` 与 dsh-cowork `src/tools/isolation.ts`（V0.6 T2 合并锁、T6 合并到 main）。

| 项 | dsh-cowork | lab | 处置 |
|---|---|---|---|
| 合并目标 | 只合进 `main`，当前检出必须是 `main` | `MergeHost` 不带目标参数 | 一致：目标固定为 `main`，写进端口注释 |
| 前置条件 | `main` 已检出、工作区干净、请求的 `headCommit` 仍是分支 HEAD、`mergeGate` 通过 | 只有冲突与成功两种结果 | **已在 lab 改**：`merge` 增加 `refused` 结果，任务留在 `merge_ready`，不写事件 |
| 冲突 | `git merge --abort`，`main` 不变，冲突文件投回主题 | 任务转 `blocked`，note 列冲突路径 | 一致：投回主题由 L7 适配器做 |
| 合并锁 | `withFileLock` 包住整段操作，等待至多 `merge.lockWaitMs`，超时回 `checkout/merge-busy` | `acquire` / `release`，占用时回 `false` | 不改端口。L7 适配器在 `acquire` 里进入 `withFileLock` 并挂起到 `release`；等锁超时回 `false`。流程保证 `release` 在 `finally` 里 |

## 迁回时要定的（写进 L0 迁回决策记录，默认值待用户确认）

- **门禁与评审由谁给。** 宿主现有合并要求同一 head 上有通过的评审请求与 `mergeGate` 证据；lab 的 `mergePermit` 收调用方给的 `gates` 与 `review`。默认：适配器从宿主的评审请求和门禁账本读出后填入 `MergeRequest`，宿主侧检查保留（`refused`），两层都过才合并。
- **谁能触发。** 宿主 `cowork_checkout_merge` 只限 master；lab 允许主题在许可通过时自行合并（V0.6 D1 已定：取代，旧路径在 L14 前不变）。
