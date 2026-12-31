import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkInLookupOnly, checkTextOnly, checkThenFetch } from '../src/pitfalls.ts'
import { BOMB_BYTES, SECRET, startWorld } from './world.ts'

test('反例 1：只看网址文字，被域名、跳转绕过', async (t) => {
  const world = await startWorld(t)
  await assert.rejects(checkTextOnly(world.inside, world.env), /blocked/) // 看起来有效
  assert.equal(await checkTextOnly(world.at('intranet.test'), world.env), SECRET)
  assert.equal(await checkTextOnly(world.at('public.test', '/to-inside'), world.env), SECRET)
})

test('反例 2：先检查再 fetch，第二次解析换成了内网地址', async (t) => {
  const world = await startWorld(t)
  await assert.rejects(checkThenFetch(world.at('intranet.test'), world.env), /blocked/) // 看起来有效
  assert.equal(await checkThenFetch(world.at('rebind.test'), world.env), SECRET)
  assert.equal(world.rebindCalls(), 2)
})

test('反例 3：只在 lookup 里检查，直接写 IP 就绕过', async (t) => {
  const world = await startWorld(t)
  await assert.rejects(checkInLookupOnly(world.at('intranet.test'), world.env)) // 看起来有效
  assert.equal(await checkInLookupOnly(world.inside, world.env), SECRET)
})

test('反例：不限大小，很小的压缩包在内存里变成 20 MB', async (t) => {
  const world = await startWorld(t)
  const text = await checkTextOnly(world.at('public.test', '/bomb'), world.env)
  assert.equal(text.length, BOMB_BYTES)
})
