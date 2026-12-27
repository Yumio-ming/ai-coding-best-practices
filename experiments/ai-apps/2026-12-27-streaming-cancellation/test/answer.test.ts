// 不启动 Next.js，直接测 answer() 的几种结局。
import Anthropic from '@anthropic-ai/sdk'
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { answer, type Outcome } from '../lib/answer.ts'
import { fromNdjson, toNdjson } from '../lib/ndjson.ts'
import type { ChatEvent } from '../lib/protocol.ts'
import { fakeClaude, TOKEN } from './fake-claude.ts'

let claude: Awaited<ReturnType<typeof fakeClaude>>
let client: Anthropic
before(async () => {
  claude = await fakeClaude()
  client = new Anthropic({ apiKey: 'test', baseURL: claude.url, maxRetries: 0 })
})
after(() => claude.close())

async function run(options: { signal?: AbortSignal; timeoutMs?: number } = {}) {
  const outcomes: Outcome[] = []
  const events: ChatEvent[] = []
  const signal = options.signal ?? new AbortController().signal
  for await (const event of answer(client, '你好', { ...options, signal, onEnd: (o) => outcomes.push(o) })) {
    events.push(event)
  }
  assert.equal(outcomes.length, 1, 'onEnd 应该恰好调用一次')
  return { events, outcome: outcomes[0]! }
}

test('正常说完：最后一个事件是 done', async () => {
  claude.play({ tokens: 3 })
  const { events, outcome } = await run()
  assert.deepEqual(events.at(-1), { type: 'done', stopReason: 'end_turn' })
  assert.deepEqual(outcome, { status: 'complete', text: TOKEN.repeat(3) })
})

test('上游中途报错：发 error，且不泄露内部信息', async () => {
  claude.play({ tokens: 3, ending: 'error' })
  const { events, outcome } = await run()
  assert.equal(events.at(-1)?.type, 'error')
  assert.doesNotMatch(JSON.stringify(events), /internal-detail/)
  assert.equal(outcome.status, 'failed')
})

test('上游悄悄断开：判为失败，不当作说完', async () => {
  claude.play({ tokens: 3, ending: 'silent' })
  const { events, outcome } = await run()
  assert.equal(events.at(-1)?.type, 'error')
  assert.equal(outcome.status, 'failed')
})

test('超时：告诉用户失败，并断开上游', async () => {
  claude.play({ tokens: 500 })
  const { events, outcome } = await run({ timeoutMs: 200 })
  assert.equal(events.at(-1)?.type, 'error')
  assert.equal(outcome.status, 'failed')
  const call = claude.calls.at(-1)!
  await call.closed
  assert.equal(call.cancelled, true)
})

test('消费方提前退出：记为 cancelled，并断开上游', async () => {
  claude.play({ tokens: 500 })
  let outcome: Outcome | undefined
  const body = toNdjson(answer(client, '你好', { signal: new AbortController().signal, onEnd: (o) => (outcome = o) }))
  for await (const _ of fromNdjson(body)) break
  const call = claude.calls.at(-1)!
  await call.closed
  assert.equal(call.cancelled, true)
  assert.equal(outcome?.status, 'cancelled')
})

test('读取端：切碎的汉字能拼回来，缺少结尾事件会抛错', async () => {
  const bytes = new TextEncoder().encode(`{"type":"text","text":"你好"}\n`)
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
  const events: ChatEvent[] = []
  await assert.rejects(async () => {
    for await (const event of fromNdjson(body)) events.push(event)
  }, /不完整/)
  assert.deepEqual(events, [{ type: 'text', text: '你好' }])
})

test('反例：create({ stream: true }) 被取消时，循环安静地结束', async () => {
  claude.play({ tokens: 500 })
  const controller = new AbortController()
  const stream = await client.messages.create(
    { model: 'claude-opus-5-6', max_tokens: 100, stream: true, messages: [{ role: 'user', content: '你好' }] },
    { signal: controller.signal },
  )
  let received = 0
  for await (const event of stream) {
    if (event.type === 'content_block_delta' && ++received === 3) controller.abort()
  }
  // 走到这里没有任何异常。此时保存“完整回答”，存下的就是半截。
  assert.ok(received < 500)
})

test('反例：create({ stream: true }) 遇到上游悄悄断开，也不报错', async () => {
  claude.play({ tokens: 3, ending: 'silent' })
  const stream = await client.messages.create({
    model: 'claude-opus-5-6', max_tokens: 100, stream: true, messages: [{ role: 'user', content: '你好' }],
  })
  const types: string[] = []
  for await (const event of stream) types.push(event.type)
  assert.ok(!types.includes('message_stop')) // 循环正常结束，但其实没说完
})

test('反例：只靠 cancel()、不传 signal，模型思考期间停不下来', async (t) => {
  claude.play({ tokens: 200, thinkMs: 500 })
  const neverAborts = new AbortController().signal
  const body = toNdjson(answer(client, '你好', { signal: neverAborts, onEnd: () => {} }))
  const reader = body.getReader()
  const pending = reader.read()
  const before = claude.calls.length
  while (claude.calls.length === before) await sleep(5)

  const start = performance.now()
  await reader.cancel()
  await pending
  await claude.calls.at(-1)!.closed
  const waited = Math.round(performance.now() - start)
  t.diagnostic(`离开后过了 ${waited} 毫秒，上游才停`)
  assert.ok(waited > 300) // 要等到第一个字出来，生成器才有机会退出
})
