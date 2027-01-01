import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { json } from 'node:stream/consumers'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

type Body = Anthropic.MessageCreateParams
type Position = { key: string; tokens: number; marked: boolean }
const MINIMUM = 512 // Opus 5.6 的最短可缓存长度
const LOOKBACK = 20 // 每个断点最多往前查 20 个位置，断点自己算第 1 个

// 把请求变成一串位置。连续的 tool_use 或 tool_result 合并成一个位置。
function positions(body: Body): Position[] {
  const blocks: { kind: string; value: Record<string, unknown> }[] = []
  const add = (kind: string, content: unknown) => {
    const list = typeof content === 'string' ? [{ type: 'text', text: content }] : ((content ?? []) as object[])
    for (const value of list) blocks.push({ kind, value: { ...value } })
  }
  add('tool', body.tools)
  add('system', body.system)
  for (const message of body.messages) add(message.role, message.content)
  if (body.cache_control) blocks.at(-1)!.value.cache_control = body.cache_control

  const result: Position[] = []
  const hash = createHash('sha256').update(body.model)
  let tokens = 0
  let previous = ''
  for (const { kind, value: { cache_control, ...value } } of blocks) {
    const text = JSON.stringify(value)
    hash.update(`\n${kind}:${text}`)
    tokens += Math.ceil(text.length / 4) // 粗略估算，不是真实分词
    const position = { key: hash.copy().digest('hex'), tokens, marked: cache_control !== undefined }
    const run = value.type === 'tool_use' || value.type === 'tool_result' ? `${kind}:${value.type}` : ''
    if (run && run === previous) {
      position.marked ||= result.at(-1)!.marked
      result[result.length - 1] = position
    } else result.push(position)
    previous = run
  }
  return result
}

// 按官方文档的规则计算缓存。没有模拟过期、thinking、tool_choice 和 1 小时缓存。
export async function fakeApi(t: TestContext, delay = 0) {
  const cache = new Set<string>()
  const bodies: Body[] = []
  const server = createServer(async (req, res) => {
    const body = (await json(req)) as Body
    bodies.push(body)
    const all = positions(body)
    const marks = all.flatMap((p, i) => (p.marked ? [i] : []))
    let hit = -1
    for (const mark of marks.toReversed()) {
      for (let i = mark; i > mark - LOOKBACK && i >= 0 && hit < 0; i--) if (cache.has(all[i]!.key)) hit = i
    }
    const read = all[hit]?.tokens ?? 0
    const writes = marks.filter((i) => i > hit && all[i]!.tokens >= MINIMUM).map((i) => all[i]!)
    const end = writes.at(-1)?.tokens ?? read
    const usage = {
      input_tokens: all.at(-1)!.tokens - end, output_tokens: 10,
      cache_read_input_tokens: read, cache_creation_input_tokens: end - read,
      cache_creation: { ephemeral_5m_input_tokens: end - read, ephemeral_1h_input_tokens: 0 },
    }
    const message = {
      id: `msg_${bodies.length}`, type: 'message', role: 'assistant', model: body.model,
      content: [{ type: 'text', text: '好的。'.repeat(20), citations: null }],
      stop_reason: 'end_turn', stop_sequence: null, stop_details: null, usage,
    }
    await sleep(delay)
    for (const { key } of writes) cache.add(key) // 开始回复时才可读
    if (!body.stream) {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(message))
      return
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const send = (event: { type: string }) => res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
    const block = { type: 'text', text: '', citations: null }
    send({ type: 'message_start', message: { ...message, content: [], stop_reason: null } } as never)
    send({ type: 'content_block_start', index: 0, content_block: block } as never)
    send({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '好的。' } } as never)
    await sleep(delay)
    send({ type: 'content_block_stop', index: 0 } as never)
    send({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } } as never)
    send({ type: 'message_stop' })
    res.end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const { port } = server.address() as AddressInfo
  const client = new Anthropic({ apiKey: 'test', baseURL: `http://127.0.0.1:${port}`, maxRetries: 0 })
  return { client, bodies }
}
