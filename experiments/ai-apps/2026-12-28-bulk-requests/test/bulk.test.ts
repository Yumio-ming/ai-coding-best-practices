import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient, summarizeAll } from '../src/bulk.ts'
import { BAD_ITEM, BUSY, fakeApi, makeItems, OWN_LIMIT, SPEND_CAP } from './fake-api.ts'
import { tmpFile } from './tmp.ts'

test('同时进行的请求不超过上限，结果按 id 对应', async (t) => {
  const api = await fakeApi(t, (id) => ({ delay: id === 'f0' ? 150 : 10 })) // f0 最后才完成
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const report = await summarizeAll(client, makeItems(30), { path: tmpFile(t), concurrency: 4 })
  assert.equal(report.results.size, 30)
  assert.equal(report.results.get('f0'), '总结 f0')
  assert.equal(api.stats.peak, 4)
})

test('一条失败不影响其他，也不会被存下来', async (t) => {
  const api = await fakeApi(t, (id) => (id === 'f3' ? BAD_ITEM : id === 'f5' ? { stop: 'max_tokens' } : {}))
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const options = { path: tmpFile(t), concurrency: 4 }
  const report = await summarizeAll(client, makeItems(10), options)
  assert.equal(report.results.size, 8)
  assert.deepEqual(report.failed.map((f) => f.id).sort(), ['f3', 'f5'])
  assert.equal(report.stoppedBy, null)

  await summarizeAll(client, makeItems(10), options)
  assert.equal(api.count('f0'), 1) // 成功的不重跑
  assert.equal(api.count('f3'), 2) // 失败的再试
})

test('一个请求被限流，其他请求也跟着等', async (t) => {
  let busyUntil = 0
  const api = await fakeApi(t, (_id, nth) => {
    if (nth === 4) busyUntil = Date.now() + 900 // 第 4 个请求开始限流
    return Date.now() < busyUntil ? BUSY : { delay: 100 * nth }
  })
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const report = await summarizeAll(client, makeItems(8), { path: tmpFile(t), concurrency: 4 })
  assert.equal(report.results.size, 8)
  assert.equal(api.calls.filter((call) => call.status === 429).length, 1)
})

test('月度支出上限：不重试，整批停下，没做的留到下次', async (t) => {
  const api = await fakeApi(t, (_id, nth) => (nth > 5 ? SPEND_CAP : {}))
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const report = await summarizeAll(client, makeItems(20), { path: tmpFile(t), concurrency: 1 })
  assert.match(report.stoppedBy ?? '', /usage limits/)
  assert.equal(api.calls.length, 6)
  assert.equal(report.pending.length, 15)
  assert.equal(report.failed.length, 0)
})

test('自己设的支出上限是 400，同样要停下', async (t) => {
  const api = await fakeApi(t, () => OWN_LIMIT)
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const report = await summarizeAll(client, makeItems(20), { path: tmpFile(t), concurrency: 1 })
  assert.equal(api.calls.length, 1)
  assert.equal(report.pending.length, 20)
})

test('连续失败太多条就停下', async (t) => {
  const api = await fakeApi(t, () => BAD_ITEM)
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const report = await summarizeAll(client, makeItems(100), { path: tmpFile(t), concurrency: 1 })
  assert.match(report.stoppedBy ?? '', /连续失败 5 条/)
  assert.equal(api.calls.length, 5)
})

test('手动停止：做完手上的，不再领新的', async (t) => {
  const stop = new AbortController()
  const api = await fakeApi(t, (_id, nth) => { if (nth === 4) stop.abort(); return {} })
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const report = await summarizeAll(client, makeItems(20), { path: tmpFile(t), concurrency: 2, signal: stop.signal })
  assert.equal(report.results.size, api.calls.length)
  assert.equal(report.results.size + report.pending.length, 20)
  assert.ok(api.calls.length <= 5)
})

test('id 重复或并发数无效时，一个请求都不发', async (t) => {
  const api = await fakeApi(t)
  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const path = tmpFile(t)
  const [item] = makeItems(1)
  await assert.rejects(summarizeAll(client, [item!, item!], { path, concurrency: 1 }), /重复/)
  await assert.rejects(summarizeAll(client, [item!], { path, concurrency: 0 }), RangeError)
  assert.equal(api.calls.length, 0)
})
