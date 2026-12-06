import type { RepoPath, TaskId } from '../protocol/index.ts'

/**
 * 合并（P7，lab 里模拟）：R5 合并锁 + git 合并。真实实现迁回 dsh-cowork 时由宿主合并锁与 git 适配器提供。
 * 锁是项目级的：同一时刻只有一个任务在合并。
 */
export interface MergeHost {
  /** 拿锁；已被别的任务占用返回 false（不排队，调用方下一轮再试）。同一任务重复拿返回 true。 */
  acquire(taskId: TaskId): Promise<boolean>
  /** 放锁；不是持有者时什么也不做。 */
  release(taskId: TaskId): Promise<void>
  /** 在锁内把 head 合进主干。冲突时不落盘，回冲突路径。 */
  merge(input: { readonly taskId: TaskId; readonly head: string }): Promise<
    { readonly ok: true; readonly commit: string } | { readonly ok: false; readonly conflicts: readonly RepoPath[] }
  >
}
