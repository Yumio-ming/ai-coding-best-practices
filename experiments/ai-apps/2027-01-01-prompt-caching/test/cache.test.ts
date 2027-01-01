import Anthropic from '@anthropic-ai/sdk'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask } from '../src/chat.ts'
import { firstDivergence } from '../src/divergence.ts'
import { askMany } from '../src/fan-out.ts'
import { oneShotRequest } from '../src/request.ts'
import { summarizeInput } from '../src/usage.ts'
import { fakeApi } from './fake-api.ts'
import { chat, shared, shuffled, turn } from './fixtures.ts'

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

test('多轮对话：每轮只写入新增部分，其余从缓存读取', async (t) => {
  const { client } = await fakeApi(t)
  const { usages } = await chat(client, 10)
  const turns = usages.map(summarizeInput)
  assert.equal(turns[0]!.read, 0)
  for (const [i, now] of turns.entries()) {
    if (i === 0) continue
    assert.equal(now.read, turns[i - 1]!.total) // 上一轮的全部输入都命中
    assert.ok(now.written < 300)
  }
  const cost = sum(turns.map((u) => u.cost))
  const uncached = sum(turns.map((u) => u.total))
  t.diagnostic(`10 轮输入费用是不用缓存的 ${(cost / uncached * 100).toFixed(0)}%`)
  assert.ok(cost < uncached * 0.25)
})

test('相邻请求只有追加：下一次请求以上一次为前缀', async (t) => {
  const { client, bodies } = await fakeApi(t)
  await chat(client, 4)
  for (let i = 1; i < bodies.length; i++) assert.equal(firstDivergence(bodies[i - 1]!, bodies[i]!), null)
})

test('工具返回顺序变了，缓存仍然命中', async (t) => {
  const { client } = await fakeApi(t)
  const { usages } = await chat(client, 4, (n) => (n % 2 ? shared : shuffled))
  assert.ok(usages.slice(1).every((u) => summarizeInput(u).hitRate > 0.9))
})

test('新对话也能命中公共部分', async (t) => {
  const { client } = await fakeApi(t)
  await chat(client, 1)
  const { usages } = await chat(client, 1, () => shared)
  const other = await ask(client, shared, [], { ...turn(9), userName: '另一位用户' })
  assert.ok(summarizeInput(usages[0]!).hitRate > 0.9)
  assert.ok(summarizeInput(other.usage).hitRate > 0.9)
})

test('同时提问：第一条写入，其余全部命中，也不为问题付写入费', async (t) => {
  const { client } = await fakeApi(t, 50)
  const results = await askMany(client, shared, ['问题一', '问题二', '问题三', '问题四', '问题五'])
  const usages = results.map((r) => {
    assert.equal(r.status, 'fulfilled')
    return summarizeInput(r.value.usage)
  })
  assert.deepEqual(usages.map((u) => u.written > 0), [true, false, false, false, false])
  assert.deepEqual(usages.map((u) => u.read > 0), [false, true, true, true, true])
})

test('同时提问：第一条失败时直接抛出，其余不发', async () => {
  let calls = 0
  const client = new Anthropic({
    apiKey: 'test', maxRetries: 0,
    fetch: async () => { calls++; return new Response('{}', { status: 400 }) },
  })
  await assert.rejects(askMany(client, shared, ['一', '二', '三']), Anthropic.BadRequestError)
  assert.equal(calls, 1)
})

test('内容太短：不报错，只是写入和读取都是 0', async (t) => {
  const { client } = await fakeApi(t)
  const short = { handbook: '请用中文回答。', tools: [] }
  await client.messages.create(oneShotRequest(short, '问题一'))
  const { usage } = await client.messages.create(oneShotRequest(short, '问题二'))
  assert.deepEqual([usage.cache_creation_input_tokens, usage.cache_read_input_tokens], [0, 0])
})
