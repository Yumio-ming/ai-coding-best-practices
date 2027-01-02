import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { createContext, runWithContext } from '../src/context.ts'
import { askWithGlobal, createLeakyDocLoader, handleWithLostContext } from '../src/pitfalls.ts'
import { fakeDb, post, setup, users } from './harness.ts'

test('反例 1：全局变量，所有用量都记到最后一个人头上', async (t) => {
  const { log, of } = await setup(t)
  await Promise.all(users(3).map((user, i) => askWithGlobal(user, () => sleep(5, i + 1), log)))
  assert.deepEqual(of('usage').map((entry) => entry.userId), ['user-2', 'user-2', 'user-2'])
})

test('反例 2：回答完全正常，但用量是 0，日志也没有请求编号', async (t) => {
  const { deps, of, calls } = await setup(t)
  const response = handleWithLostContext(deps, 'a', '[a] 你好', post({}, 'a'))
  await sleep(5) // 服务器总是先拿到 Response，再开始读。立刻读的话，开头几步可能碰巧还在原来的上下文里
  assert.equal(await response.text(), '字0 字1 字2 字3 ')

  assert.equal(calls.length, 2)
  assert.equal(of('request_returned')[0]!.inputTokens, 0)
  assert.equal(of('request_done')[0]!.requestId, undefined)
  assert.equal(of('usage_without_request').length, 2)
})

test('反例 3：b 读到了只有 a 能看的文档', async () => {
  const load = createLeakyDocLoader(fakeDb().query)
  const read = (user: string) => runWithContext(createContext(`req-${user}`, user), () => load('private-a'))
  assert.deepEqual(await Promise.all([read('a'), read('b')]), ['a 的 private-a', 'a 的 private-a'])
})
