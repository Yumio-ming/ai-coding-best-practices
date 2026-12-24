// 对生产构建发送真实 HTTP 请求。先运行 npm run build。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

const port = process.env.PORT ?? '4519'
const url = `http://localhost:${port}/`
let server

before(async () => {
  const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next')
  server = spawn(process.execPath, [nextBin, 'start', '-p', port], { stdio: 'ignore' })
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error('服务器启动失败：先运行 build，并检查端口')
    if (await fetch(url).then((r) => r.ok, () => false)) return
    await sleep(100)
  }
  throw new Error('服务器启动超时')
})

after(() => server?.kill())

const headers = (user) => (user ? { cookie: `demo-user=${user}` } : {})
const page = (user) => fetch(url, { headers: headers(user) }).then((r) => r.text())
const decode = (s) => s.replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')

/** 取出页面里的表单，改掉 itemId 再提交：攻击者用 curl 就能做到。 */
async function submit({ user, form, itemId }) {
  const html = await page(user)
  const body = html.match(new RegExp(`<form[^>]*data-form="${form}"[^>]*>(.*?)</form>`, 's'))?.[1]
  assert.ok(body, `页面里没有表单 ${form}`)

  const data = new FormData()
  for (const [tag] of body.matchAll(/<input[^>]*>/g)) {
    const name = tag.match(/ name="([^"]*)"/)?.[1]
    if (name) data.append(decode(name), decode(tag.match(/ value="([^"]*)"/)?.[1] ?? ''))
  }
  data.set('itemId', itemId)

  const res = await fetch(url, { method: 'POST', headers: { ...headers(user), origin: new URL(url).origin }, body: data })
  assert.equal(res.status, 200)
  return res.text()
}

async function isCompleted(user, itemId) {
  const tag = (await page(user)).match(new RegExp(`<li[^>]*data-item="${itemId}"[^>]*>`))?.[0]
  assert.ok(tag, `${user} 的页面里没有 ${itemId}`)
  return tag.includes('data-completed="true"')
}

test('推荐写法：未登录被拒绝', async () => {
  assert.match(await submit({ form: 'safe', itemId: 'item-alice' }), /请先登录/)
  assert.equal(await isCompleted('alice', 'item-alice'), false)
})

test('推荐写法：空 id 被拒绝', async () => {
  assert.match(await submit({ user: 'alice', form: 'safe', itemId: '' }), /参数不正确/)
})

test('推荐写法：alice 改不了 bob 的任务', async () => {
  assert.match(await submit({ user: 'alice', form: 'safe', itemId: 'item-bob' }), /任务不存在/)
  assert.equal(await isCompleted('bob', 'item-bob'), false)
})

test('推荐写法：alice 能完成自己的任务', async () => {
  assert.match(await submit({ user: 'alice', form: 'safe', itemId: 'item-alice' }), /已完成/)
  assert.equal(await isCompleted('alice', 'item-alice'), true)
})

test('反例：alice 改掉了 bob 的任务（漏洞复现）', async () => {
  await submit({ user: 'alice', form: 'unsafe', itemId: 'item-bob' })
  assert.equal(await isCompleted('bob', 'item-bob'), true)
})
