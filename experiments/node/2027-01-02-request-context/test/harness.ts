import Anthropic from '@anthropic-ai/sdk'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { json } from 'node:stream/consumers'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { createAi } from '../src/ai.ts'
import { createDocLoader, type QueryDocs } from '../src/docs.ts'
import { createLog, type Entry } from '../src/log.ts'

/** 问题写成 "[user-3] ..."，假服务据此知道每次调用真正属于谁，用来和日志对账。 */
export type Call = { owner: string; inputTokens: number; outputTokens: number; closed: Promise<unknown> }
type Options = { words?: number; cutAfter?: number }

// 本地假的 Claude API：真实 SDK、真实 HTTP、真实 SSE，只有内容和用量是编的。
async function fakeClaude(t: TestContext, { words = 4, cutAfter = Infinity }: Options) {
  const calls: Call[] = []
  const server = createServer(async (req, res) => {
    const body = (await json(req)) as { model: string; stream?: boolean; messages: { content: string }[] }
    const owner = /\[(.+?)\]/.exec(body.messages[0]!.content)?.[1] ?? 'unknown'
    const n = calls.length + 1
    // 每次调用的用量都不同，记错人时总数一定对不上。缓存部分也算输入。
    const usage = { input_tokens: n * 1000, cache_read_input_tokens: n, cache_creation_input_tokens: 0, output_tokens: 1 }
    calls.push({ owner, inputTokens: n * 1001, outputTokens: n * 7, closed: once(res, 'close') })
    const base = { id: 'msg_test', type: 'message', role: 'assistant', model: body.model, stop_sequence: null }
    await sleep((n * 7) % 20) // 打乱完成顺序

    if (!body.stream) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        ...base, content: [{ type: 'text', text: `[${owner}]`, citations: null }],
        stop_reason: 'end_turn', usage: { ...usage, output_tokens: n * 7 },
      }))
      return
    }
    const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    send('message_start', { message: { ...base, content: [], stop_reason: null, usage } })
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
    for (let i = 0; i < words && !res.destroyed; i++) {
      if (i === cutAfter) return res.end()
      send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: `字${i} ` } })
      await sleep(3)
    }
    if (res.destroyed) return
    send('content_block_stop', { index: 0 })
    send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: n * 7 } })
    send('message_stop', {})
    res.end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  return { calls, baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }
}

/** 假数据库：每个人只能读自己的文档，d1 每人都有一份。 */
export function fakeDb() {
  const queries: { userId: string; docId: string }[][] = []
  const query: QueryDocs = async (keys) => {
    queries.push(keys)
    await sleep(2)
    return keys.map(({ userId, docId }) => (docId === 'd1' || docId === `private-${userId}` ? `${userId} 的 ${docId}` : null))
  }
  return { query, queries }
}

export async function setup(t: TestContext, options: Options = {}) {
  const entries: Entry[] = []
  const log = createLog((entry) => entries.push(entry))
  const { calls, baseURL } = await fakeClaude(t, options)
  const client = new Anthropic({ apiKey: 'test', baseURL, maxRetries: 0 })
  const db = fakeDb()
  const of = (event: string) => entries.filter((entry) => entry.event === event)
  const spentBy = (owner: string) => {
    const own = calls.filter((call) => call.owner === owner)
    const sum = (key: 'inputTokens' | 'outputTokens') => own.reduce((total, call) => total + call[key], 0)
    return { inputTokens: sum('inputTokens'), outputTokens: sum('outputTokens') }
  }
  return {
    log, of, calls, db, spentBy,
    deps: { ai: createAi(client, log), loadDoc: createDocLoader(db.query, log), log },
  }
}

export const users = (n: number) => Array.from({ length: n }, (_, i) => `user-${i}`)
export const post = (body: unknown, user?: string, signal?: AbortSignal) =>
  new Request('http://app.test/chat', {
    method: 'POST',
    body: JSON.stringify(body),
    ...(user && { headers: { authorization: user } }),
    ...(signal && { signal }),
  })
