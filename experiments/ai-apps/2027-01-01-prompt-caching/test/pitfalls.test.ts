import type Anthropic from '@anthropic-ai/sdk'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { userMessage } from '../src/chat.ts'
import { firstDivergence } from '../src/divergence.ts'
import { askAllAtOnce, automaticOnly, slidingWindow, timeInSystem, unsortedTools } from '../src/pitfalls.ts'
import { chatRequest } from '../src/request.ts'
import { summarizeInput } from '../src/usage.ts'
import { fakeApi } from './fake-api.ts'
import { chat, shared, shuffled, turn } from './fixtures.ts'

type Request = Anthropic.MessageCreateParamsNonStreaming
// 拿推荐写法生成的历史，换一种写法重新发送每一轮
async function replay(t: Parameters<typeof fakeApi>[0], build: (messages: Anthropic.MessageParam[], n: number) => Request) {
  const { history } = await chat((await fakeApi(t)).client, 10)
  const { client, bodies } = await fakeApi(t)
  const usages: ReturnType<typeof summarizeInput>[] = []
  for (let n = 1; n <= 10; n++) {
    const { usage } = await client.messages.create(build(history.slice(0, n * 2 - 1), n))
    usages.push(summarizeInput(usage))
  }
  const total = (key: 'cost' | 'total') => usages.reduce((sum, u) => sum + u[key], 0)
  return { usages, ratio: total('cost') / total('total'), changedAt: firstDivergence(bodies.at(-2)!, bodies.at(-1)!) }
}

test('反例：时间写进 system，10 轮全部未命中，比不用缓存还贵 25%', async (t) => {
  const { usages, ratio, changedAt } = await replay(t, (messages, n) => timeInSystem(shared, messages, turn(n).now))
  assert.ok(usages.every((u) => u.read === 0))
  assert.equal(ratio, 1.25)
  assert.equal(changedAt, 'system[0]')
})

test('反例：工具顺序变化，同一段对话重新写入', async (t) => {
  const { client, bodies } = await fakeApi(t)
  const messages = [userMessage(turn(1))]
  await client.messages.create(unsortedTools(shared, messages))
  const { usage } = await client.messages.create(unsortedTools(shuffled, messages))
  assert.equal(usage.cache_read_input_tokens, 0)
  assert.equal(firstDivergence(bodies[0]!, bodies[1]!), 'tools[0]')
})

test('反例：只开自动缓存，问题每次不同，公共部分从未命中', async (t) => {
  const { client } = await fakeApi(t)
  for (const question of ['问题一', '问题二', '问题三']) {
    const { usage } = await client.messages.create(automaticOnly(shared, question))
    assert.equal(usage.cache_read_input_tokens, 0)
    assert.ok(usage.cache_creation_input_tokens! > 5_000)
  }
})

test('反例：只留最近 5 条消息，窗口滑动后对话部分每轮重写', async (t) => {
  const { usages, changedAt } = await replay(t, (messages) => slidingWindow(shared, messages, 5))
  const reads = usages.slice(3).map((u) => u.read)
  assert.equal(new Set(reads).size, 1) // 只剩工具和手册命中，不随对话增长
  assert.ok(reads[0]! > 5_000)
  assert.equal(changedAt, 'messages[0].content[0]')
})

test('反例：每轮重新计算第一条消息里的时间，历史从头失效', async (t) => {
  const { changedAt } = await replay(t, (messages, n) =>
    chatRequest(shared, [userMessage({ ...turn(1), now: turn(n).now }), ...messages.slice(1)]))
  assert.equal(changedAt, 'messages[0].content[0]')
})

test('反例：5 条同时发出，5 条都按写入价付费', async (t) => {
  const { client } = await fakeApi(t, 50)
  const results = await askAllAtOnce(client, shared, ['问题一', '问题二', '问题三', '问题四', '问题五'])
  for (const r of results) {
    assert.equal(r.status, 'fulfilled')
    assert.equal(r.value.usage.cache_read_input_tokens, 0)
    assert.ok(r.value.usage.cache_creation_input_tokens! > 5_000)
  }
})

// 一轮里追加很多块：内容没变，缓存也在，只是断点往前只查 20 个位置，找不到它。
for (const [name, split, hit] of [['拆成 25 块', true, false], ['合并成 1 块', false, true]] as const) {
  test(`一轮追加 25 段资料，${name}：对话缓存${hit ? '命中' : '未命中'}`, async (t) => {
    const { client, bodies } = await fakeApi(t)
    const { history } = await chat(client, 5)
    const docs = Array.from({ length: 25 }, (_, i) => `资料 ${i}`)
    const content = split ? docs.map((text) => ({ type: 'text' as const, text })) : docs.join('\n')
    const { usage } = await client.messages.create(chatRequest(shared, [...history, { role: 'user', content }]))
    const previous = summarizeInput((await client.messages.create(bodies[4] as Request)).usage).total
    assert.equal(firstDivergence(bodies[4]!, bodies[5]!), null) // 两种写法都是纯追加，比较请求看不出问题
    assert.equal(usage.cache_read_input_tokens === previous, hit)
    assert.ok(usage.cache_read_input_tokens! > 5_000) // system 上的断点兜底，手册仍然命中
  })
}
