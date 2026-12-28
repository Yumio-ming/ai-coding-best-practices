import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createClient, summarizeAll } from '../src/bulk.ts'
import { keyOf, openStore } from '../src/store.ts'
import { fakeApi, makeItems } from './fake-api.ts'
import { tmpFile } from './tmp.ts'

const savedIds = (path: string) =>
  readFileSync(path, 'utf8').trim().split('\n').map((line) => (JSON.parse(line) as { id: string }).id)

test('进程被强行结束后续跑：存过的不再请求', async (t) => {
  const path = tmpFile(t)
  let kill = () => {}
  const api = await fakeApi(t, (_id, nth) => { if (nth === 11) kill(); return { delay: 60 } })
  const child = spawn(process.execPath, [join(import.meta.dirname, 'worker.ts'), api.baseURL, path], { stdio: 'inherit' })
  kill = () => child.kill('SIGKILL')
  await once(child, 'exit')

  const before = savedIds(path)
  assert.ok(before.length > 0 && before.length < 20)

  const client = createClient({ apiKey: 'test', baseURL: api.baseURL })
  const report = await summarizeAll(client, makeItems(20), { path, concurrency: 3 })
  assert.equal(report.results.size, 20)
  for (const id of before) assert.equal(api.count(id), 1)
  // 被打断时正在进行的最多 3 条，会再请求一次。
  assert.ok(api.calls.length <= 20 + 3)
  t.diagnostic(`中断前存了 ${before.length} 条，总共请求 ${api.calls.length} 次`)
})

test('最后一行没写完：丢掉它，新结果仍然完整', (t) => {
  const path = tmpFile(t)
  openStore(path).add({ key: 'a', id: 'a', text: '好' })
  appendFileSync(path, '{"key":"b","id":"b","te')
  openStore(path).add({ key: 'c', id: 'c', text: '好' })
  assert.deepEqual(savedIds(path), ['a', 'c'])
})

test('请求参数变了，键就变，不会用到旧结果', () => {
  assert.equal(keyOf('a', { model: 'x' }), keyOf('a', { model: 'x' }))
  assert.notEqual(keyOf('a', { model: 'x' }), keyOf('a', { model: 'y' }))
})
