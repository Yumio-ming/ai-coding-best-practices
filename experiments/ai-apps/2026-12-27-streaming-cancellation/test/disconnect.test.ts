// 对 Next.js 生产构建发真实请求，中途断开，看上游有没有停。先运行 build。
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { fakeClaude, TOKEN } from './fake-claude.ts'

let claude: Awaited<ReturnType<typeof fakeClaude>>
let next: ChildProcess
let origin: string
let output = ''

async function freePort() {
  const probe = createServer().listen(0)
  await once(probe, 'listening')
  const { port } = probe.address() as AddressInfo
  probe.close()
  return port
}

before(async () => {
  claude = await fakeClaude()
  const port = await freePort()
  origin = `http://localhost:${port}`
  const bin = createRequire(import.meta.url).resolve('next/dist/bin/next')
  next = spawn(process.execPath, [bin, 'start', '-p', String(port)], {
    env: { ...process.env, ANTHROPIC_BASE_URL: claude.url, ANTHROPIC_API_KEY: 'test' },
  })
  next.stdout!.on('data', (chunk) => (output += chunk))
  next.stderr!.on('data', (chunk) => (output += chunk))
  for (let i = 0; i < 150; i++) {
    if (next.exitCode !== null) throw new Error(`服务器启动失败，先运行 build：\n${output}`)
    if (await fetch(origin).then((r) => r.ok, () => false)) return
    await sleep(100)
  }
  throw new Error('服务器启动超时')
})
after(() => {
  next?.kill()
  claude?.close()
})

const ask = (path: string, signal?: AbortSignal) =>
  fetch(origin + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: '你好' }),
    signal,
  })

/** 收到第一块内容后断开，等上游这次请求结束，返回它的记录。 */
async function leaveAfterFirstChunk(path: string) {
  claude.play({ tokens: 200 })
  const controller = new AbortController()
  const response = await ask(path, controller.signal)
  await response.body!.getReader().read()
  controller.abort()
  const call = claude.calls.at(-1)!
  await call.closed
  return call
}

test('推荐写法：说到一半离开，上游随即停止', async (t) => {
  const call = await leaveAfterFirstChunk('/api/chat')
  t.diagnostic(`上游发了 ${call.sent} / 200 个字`)
  assert.equal(call.cancelled, true)
  assert.ok(call.sent < 100)
  await sleep(100)
  assert.match(output, /"route":"chat","status":"cancelled"/)
})

test('推荐写法：还在思考、一个字没出时离开，上游也停止', async () => {
  claude.play({ tokens: 200, thinkMs: 1000 })
  const before = claude.calls.length
  const controller = new AbortController()
  const pending = ask('/api/chat', controller.signal).catch(() => {})
  while (claude.calls.length === before) await sleep(10)
  controller.abort()
  await pending
  const call = claude.calls.at(-1)!
  await call.closed
  assert.equal(call.cancelled, true)
  assert.equal(call.sent, 0)
})

test('推荐写法：上游报错时状态码仍是 200，靠 error 事件区分', async () => {
  claude.play({ tokens: 3, ending: 'error' })
  const response = await ask('/api/chat')
  assert.equal(response.status, 200)
  const last = (await response.text()).trim().split('\n').at(-1)!
  assert.equal(JSON.parse(last).type, 'error')
})

test('推荐写法：空问题返回 400，不调用模型', async () => {
  const before = claude.calls.length
  const response = await fetch(`${origin}/api/chat`, { method: 'POST', body: '{"question":" "}' })
  assert.equal(response.status, 400)
  assert.equal(claude.calls.length, before)
})

test('反例：用户走了，上游仍把 200 个字全部生成完', async (t) => {
  const call = await leaveAfterFirstChunk('/api/chat-leaky')
  t.diagnostic(`上游发了 ${call.sent} / 200 个字`)
  assert.equal(call.cancelled, false)
  assert.equal(call.sent, 200)
})

test('反例：上游报错，浏览器看到的却像正常说完', async () => {
  claude.play({ tokens: 3, ending: 'error' })
  const response = await ask('/api/chat-leaky')
  assert.equal(response.status, 200)
  assert.equal(await response.text(), TOKEN.repeat(3)) // 没有异常，也没有任何提示
})
