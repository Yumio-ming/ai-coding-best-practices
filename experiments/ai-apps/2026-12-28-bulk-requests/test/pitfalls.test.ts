import Anthropic from '@anthropic-ai/sdk'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { test } from 'node:test'
import { summarizeAll } from '../src/bulk.ts'
import { appendBlindly, retryOnTop, summarizeAllAtOnce } from '../src/pitfalls.ts'
import { BAD_ITEM, BUSY, fakeApi, makeItems, SPEND_CAP } from './fake-api.ts'
import { tmpFile } from './tmp.ts'

test('反例：Promise.all 一次全发，一条失败就丢掉其余 99 条', async (t) => {
  const api = await fakeApi(t, (id) => (id === 'f50' ? BAD_ITEM : { delay: 300 }))
  const client = new Anthropic({ apiKey: 'test', baseURL: api.baseURL })
  await assert.rejects(summarizeAllAtOnce(client, makeItems(100)), Anthropic.BadRequestError)
  while (api.stats.active > 0 || api.calls.length < 100) await new Promise((r) => setTimeout(r, 20))
  assert.equal(api.calls.filter((call) => call.status === 200).length, 99)
  t.diagnostic(`同时进行的请求最多 ${api.stats.peak} 个`)
  assert.ok(api.stats.peak > 50)
})

test('反例：两层重试相乘，一条请求发了 9 次', async (t) => {
  const api = await fakeApi(t, () => ({ status: 500, headers: { 'retry-after-ms': '1' } }))
  const client = new Anthropic({ apiKey: 'test', baseURL: api.baseURL }) // 默认重试 2 次
  await assert.rejects(retryOnTop(client, makeItems(1)[0]!))
  assert.equal(api.calls.length, 9)
})

test('反例：没有共享闸门，限流期间其他请求照样撞上去', async (t) => {
  let busyUntil = 0
  const api = await fakeApi(t, (_id, nth) => {
    if (nth === 4) busyUntil = Date.now() + 900
    return Date.now() < busyUntil ? BUSY : { delay: 100 * nth }
  })
  const client = new Anthropic({ apiKey: 'test', baseURL: api.baseURL, maxRetries: 5 })
  await summarizeAll(client, makeItems(8), { path: tmpFile(t), concurrency: 4 })
  assert.equal(api.calls.filter((call) => call.status === 429).length, 4)
})

test('反例：只用 SDK 默认重试，到了支出上限还会白试 2 次', async (t) => {
  const api = await fakeApi(t, () => SPEND_CAP)
  const client = new Anthropic({ apiKey: 'test', baseURL: api.baseURL })
  await summarizeAll(client, makeItems(1), { path: tmpFile(t), concurrency: 1 })
  assert.equal(api.calls.length, 3)
})

test('反例：直接追加，新结果会和半行粘在一起', (t) => {
  const path = tmpFile(t)
  writeFileSync(path, '{"id":"a"}\n{"id":"b","te')
  appendBlindly(path, { id: 'c' })
  const lines = readFileSync(path, 'utf8').trim().split('\n')
  assert.equal(lines.length, 2)
  assert.throws(() => JSON.parse(lines[1]!), SyntaxError)
})
