import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { createHandler } from '../src/handler.ts'
import { post, setup, users } from './harness.ts'

setFlagsFromString('--expose-gc')
const gc = runInNewContext('gc') as () => void

const authenticate = async (request: Request) => request.headers.get('authorization')

test('20 人同时提问：每个人的用量都和假服务的账一致', async (t) => {
  const { deps, of, calls, spentBy } = await setup(t)
  const handle = createHandler({ ...deps, authenticate })

  const requestIds = await Promise.all(users(20).map(async (user) => {
    const response = await handle(post({ question: `[${user}] 你好`, docId: 'd1' }, user))
    assert.equal(await response.text(), '字0 字1 字2 字3 ')
    return [user, response.headers.get('x-request-id')] as const
  }))

  assert.equal(calls.length, 40)
  assert.equal(new Set(requestIds.map(([, id]) => id)).size, 20)
  for (const [user, requestId] of requestIds) {
    const done = of('request_done').filter((entry) => entry.requestId === requestId)
    assert.deepEqual(done, [{ event: 'request_done', requestId, status: 'complete', complete: true, ...spentBy(user) }])
    assert.equal(of('ai_call').filter((entry) => entry.requestId === requestId).length, 2)
  }
  assert.equal(of('usage_without_request').length, 0)
})

test('用户中途离开：仍然记到这个请求，并标明用量不完整', async (t) => {
  const { deps, of, calls } = await setup(t, { words: 200 })
  const response = await createHandler({ ...deps, authenticate })(post({ question: '[a] 你好', docId: 'd1' }, 'a'))

  const reader = response.body!.getReader()
  await reader.read()
  await reader.cancel()
  await calls[1]!.closed // 上游连接也关了，不再继续生成

  const [done, ...rest] = of('request_done')
  assert.equal(rest.length, 0)
  assert.equal(done!.requestId, response.headers.get('x-request-id'))
  assert.equal(done!.status, 'cancelled')
  assert.equal(done!.complete, false)
  assert.equal(done!.inputTokens, calls[0]!.inputTokens + calls[1]!.inputTokens)
  assert.equal(of('usage_without_request').length, 0)
})

test('连接断开触发 signal：垃圾回收之后仍然有效，也不算故障', async (t) => {
  const { deps, of } = await setup(t, { words: 200 })
  const abort = new AbortController()
  const response = await createHandler({ ...deps, authenticate })(
    post({ question: '[a] 你好', docId: 'd1' }, 'a', abort.signal),
  )
  const reader = response.body!.getReader()
  await reader.read()
  await sleep(10)
  gc()
  await sleep(10)
  abort.abort()
  await assert.rejects(async () => { while (!(await reader.read()).done); })

  assert.equal(of('request_done')[0]!.status, 'cancelled')
  assert.equal(of('request_error').length, 0)
})

test('上游说到一半断开：错误日志带着请求编号，用户不会收到看似完整的回答', async (t) => {
  const { deps, of } = await setup(t, { cutAfter: 2 })
  const response = await createHandler({ ...deps, authenticate })(post({ question: '[a] 你好', docId: 'd1' }, 'a'))
  await assert.rejects(response.text())

  const requestId = response.headers.get('x-request-id')
  assert.equal(of('request_error')[0]!.requestId, requestId)
  assert.equal(of('request_done')[0]!.status, 'failed')
  assert.equal(of('request_done')[0]!.complete, false)
})

test('没登录或格式不对：不调用模型', async (t) => {
  const { deps, calls } = await setup(t)
  const handle = createHandler({ ...deps, authenticate })
  assert.equal((await handle(post({ question: 'x', docId: 'd1' }))).status, 401)
  for (const body of [null, {}, { question: '', docId: 'd1' }, { question: 'x'.repeat(4001), docId: 'd1' }, { question: 'x', docId: 1 }]) {
    assert.equal((await handle(post(body, 'a'))).status, 400)
  }
  assert.equal(calls.length, 0)
})
