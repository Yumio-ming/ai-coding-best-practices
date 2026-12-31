import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { createSafeFetch, FetchRefused, type SafeFetchOptions } from '../src/safe-fetch.ts'
import { startWorld } from './world.ts'

async function setup(t: TestContext, options: SafeFetchOptions = {}) {
  const world = await startWorld(t)
  const safeFetch = createSafeFetch({ ...world.env, allowedPorts: [String(world.port)], ...options })
  t.after(() => safeFetch.close())
  return { world, safeFetch }
}

const refused = (pattern: RegExp) => (error: unknown) => {
  assert.ok(error instanceof FetchRefused, String(error))
  assert.match(error.message, pattern)
  return true
}

test('正常页面能读，跟随站内跳转，Host 仍是原来的域名', async (t) => {
  const { world, safeFetch } = await setup(t)
  const page = await safeFetch(world.at('public.test', '/moved'))
  assert.equal(page.url, world.at('public.test'))
  assert.match(page.text, /你好/)
  assert.match(page.text, new RegExp(`host: public.test:${world.port}`))
  assert.equal(page.truncated, false)
})

test('通往内网的各种写法都被拒绝，内网没有收到任何请求', async (t) => {
  const { world, safeFetch } = await setup(t)
  for (const url of [
    world.inside,
    world.at('2130706433'),
    world.at('0x7f.1'),
    world.at('[::1]'),
    world.at('[::ffff:127.0.0.1]'),
    world.at('intranet.test'),
    world.at('mixed.test'),
    world.at('public.test', '/to-inside'),
    world.at('public.test', '/to-inside-name'),
  ]) await assert.rejects(safeFetch(url), refused(/not a public website/), url)
  assert.equal(world.internalHits(), 0)
})

test('域名不存在和指向内网，得到同一句话', async (t) => {
  const { world, safeFetch } = await setup(t)
  const message = (url: string) => safeFetch(url).then(() => '', (error: Error) => error.message)
  assert.equal(await message(world.at('missing.test')), await message(world.at('intranet.test')))
})

test('DNS 换地址：只解析一次，连的就是检查过的地址', async (t) => {
  const { world, safeFetch } = await setup(t)
  assert.match((await safeFetch(world.at('rebind.test'))).text, /你好/)
  assert.equal(world.rebindCalls(), 1)
  assert.equal(world.internalHits(), 0)
})

test('协议、端口、账号和文件类型', async (t) => {
  const { world, safeFetch } = await setup(t)
  await assert.rejects(safeFetch('file:///etc/passwd'), refused(/http and https/))
  await assert.rejects(safeFetch(world.at('public.test', '/to-file')), refused(/http and https/))
  await assert.rejects(safeFetch('http://public.test:6379/'), refused(/Port 6379/))
  await assert.rejects(safeFetch(`http://user:pass@public.test:${world.port}/`), refused(/username/))
  await assert.rejects(safeFetch(world.at('public.test', '/image')), refused(/text pages/))
  await assert.rejects(safeFetch('/relative'), refused(/valid absolute/))
})

test('无限跳转、慢响应和压缩炸弹都有上限', async (t) => {
  const { world, safeFetch } = await setup(t, { timeoutMs: 1000, maxBytes: 1000 })
  await assert.rejects(safeFetch(world.at('public.test', '/loop')), refused(/More than 3 redirects/))
  assert.equal(world.loopHits(), 4) // 第一次请求加 3 次跳转
  const page = await safeFetch(world.at('public.test', '/bomb'))
  assert.equal(page.text.length, 1000)
  assert.equal(page.truncated, true)
  await assert.rejects(safeFetch(world.at('public.test', '/slow')), refused(/longer than 1000 ms/))
})
