/**
 * 主题目录的最小内存实现（?demo=live）：让浏览器里的真实核心能跑路由与派发。
 * 原型专用，可以丢弃；迁回 dsh-cowork 时由宿主适配器替代（index.json + session/list + 结构化打分）。
 *
 * 打分故意返回空列表：首次派发一律 create，两个 Feature 各自拿到一个主题；
 * 之后 Feature 已绑定主题，路由走 Feature 亲和（reuse），不再依赖打分。
 */
import type {
  Feature,
  RepoPath,
  SessionId,
  Task,
  TopicId,
  TopicProfile,
  TopicRuntime,
} from '../../../src/protocol/index.ts'
import type { TopicDirectory } from '../../../src/ports/index.ts'

export class MemoryTopicDirectory implements TopicDirectory {
  readonly topics = new Map<TopicId, TopicProfile>()
  readonly runtimeOverrides = new Map<TopicId, Partial<TopicRuntime>>()
  #nextId = 1

  seed(profile: TopicProfile): void {
    this.topics.set(profile.topicId, profile)
  }

  async list(): Promise<readonly TopicProfile[]> {
    return [...this.topics.values()]
  }

  async runtime(): Promise<readonly TopicRuntime[]> {
    return [...this.topics.values()].map((topic) => ({
      topicId: topic.topicId,
      running: false,
      pendingReview: false,
      contextTokens: null,
      contextWindow: null,
      inFlightPaths: [],
      ...(this.runtimeOverrides.get(topic.topicId) ?? {}),
    }))
  }

  async score(_task: Task, _feature: Feature): Promise<readonly { readonly topicId: TopicId; readonly score: number }[]> {
    return []
  }

  async create(profile: { readonly title: string; readonly scope: string; readonly ownedPaths: readonly RepoPath[] }): Promise<TopicId> {
    const topicId = `topic-${this.#nextId++}`
    this.topics.set(topicId, {
      topicId,
      title: profile.title,
      scope: profile.scope,
      ownedPaths: [...profile.ownedPaths],
      aliases: [],
      sessionId: null,
      archived: false,
    })
    return topicId
  }

  async bindSession(topicId: TopicId, sessionId: SessionId): Promise<void> {
    const topic = this.topics.get(topicId)
    if (topic === undefined) throw new Error(`未知主题：${topicId}`)
    this.topics.set(topicId, { ...topic, sessionId })
  }
}
