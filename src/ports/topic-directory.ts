/**
 * 主题目录端口：路由器要的主题画像、运行态与结构化匹配分数，以及建主题、绑会话。
 *
 * 宿主适配器对应 dsh-cowork 的 index.json 主题记录 + session/list + src/domains/routing/routing.ts 的结构化打分；
 * 原型里由测试夹具或内存适配器模拟。
 */
import type { Feature, RepoPath, SessionId, Task, TopicId, TopicProfile, TopicRuntime } from '../protocol/index.ts'

export interface TopicDirectory {
  list(): Promise<readonly TopicProfile[]>
  runtime(): Promise<readonly TopicRuntime[]>
  /** 现有结构化匹配器对任务的打分（ownedPaths/aliases +3，title/scope +2，digest +1，近期 +0.5）。 */
  score(task: Task, feature: Feature): Promise<readonly { readonly topicId: TopicId; readonly score: number }[]>
  create(profile: { readonly title: string; readonly scope: string; readonly ownedPaths: readonly RepoPath[] }): Promise<TopicId>
  bindSession(topicId: TopicId, sessionId: SessionId): Promise<void>
}
