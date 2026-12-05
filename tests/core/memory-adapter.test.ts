import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryPorts } from '../../src/adapters/memory/index.ts'

test('内存事件日志：seq 连续分配，订阅者收到新事件', async () => {
  const ports = createMemoryPorts()
  const seen: number[] = []
  ports.events.subscribe((event) => seen.push(event.seq))
  const written = await ports.events.append([
    { at: ports.clock.now(), projectId: 'p', type: 'timer.cleared', actor: 'plugin', payload: { timerId: 't1' } },
    { at: ports.clock.now(), projectId: 'p', type: 'timer.cleared', actor: 'plugin', payload: { timerId: 't2' } },
  ])
  assert.deepEqual(written.map((e) => e.seq), [1, 2])
  assert.deepEqual(seen, [1, 2])
  assert.equal(await ports.events.head(), 2)
  assert.deepEqual((await ports.events.read(1)).map((e) => e.seq), [2])
})

test('手动时钟只在推进时变化', () => {
  const ports = createMemoryPorts('2026-12-05T00:00:00.000Z')
  ports.clock.advance(90)
  assert.equal(ports.clock.now(), '2026-12-05T00:01:30.000Z')
})

test('内存会话：排队消息可撤回，撤回两次第二次失败', async () => {
  const { sessions } = createMemoryPorts()
  const sessionId = await sessions.createTopicSession({ topicId: 't', title: 't', seed: 'brief' })
  const id = await sessions.prompt({ sessionId, text: 'hi', mode: 'queue' })
  assert.equal(await sessions.retract({ sessionId, hostMessageId: id }), true)
  assert.equal(await sessions.retract({ sessionId, hostMessageId: id }), false)
})
