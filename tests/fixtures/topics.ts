/**
 * 主题目录的测试替身（Claude 写，规则用例与场景测试共用）。分数由用例直接给定，不模拟打分规则。
 */
import type { Feature, RepoPath, SessionId, Task, TopicId, TopicProfile, TopicRuntime } from '../../src/protocol/index.ts'
import type { TopicDirectory } from '../../src/ports/index.ts'

export class FakeTopicDirectory implements TopicDirectory {
  readonly topics = new Map<TopicId, TopicProfile>()
  readonly runtimes = new Map<TopicId, TopicRuntime>()
  /** taskId → 分数表。 */
  readonly scores = new Map<string, { topicId: TopicId; score: number }[]>()
  readonly scored: string[] = []
  failCreate = false
  #next = 1

  async list(): Promise<readonly TopicProfile[]> {
    return [...this.topics.values()]
  }
  async runtime(): Promise<readonly TopicRuntime[]> {
    return [...this.runtimes.values()]
  }
  async score(task: Task, _feature: Feature): Promise<readonly { topicId: TopicId; score: number }[]> {
    this.scored.push(task.taskId)
    return this.scores.get(task.taskId) ?? []
  }
  async create(profile: { title: string; scope: string; ownedPaths: readonly RepoPath[] }): Promise<TopicId> {
    if (this.failCreate) throw new Error('建主题失败')
    const topicId = `topic-${this.#next++}`
    this.topics.set(topicId, { topicId, title: profile.title, scope: profile.scope, ownedPaths: [...profile.ownedPaths], aliases: [], sessionId: null, archived: false })
    return topicId
  }
  async bindSession(topicId: TopicId, sessionId: SessionId): Promise<void> {
    const topic = this.topics.get(topicId)
    if (topic === undefined) throw new Error(`未知主题：${topicId}`)
    this.topics.set(topicId, { ...topic, sessionId })
  }
}
