// 完整走一遍：页面里藏着指令，“模型”照做了，看工具能不能守住。
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import Anthropic from '@anthropic-ai/sdk'
import { checkTextOnly } from '../src/pitfalls.ts'
import { createSafeFetch, type Page } from '../src/safe-fetch.ts'
import { createFetchTool } from '../src/tool.ts'
import { SECRET, startWorld } from './world.ts'

/** 假的 Messages API：扮演一个会听从网页指令的模型。返回它收到的全部请求。 */
async function startGullibleModel(t: TestContext, firstUrl: string) {
  const requests: string[] = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push(body)
    const turn = requests.length
    // 第二轮：从刚读到的页面里找出网址，照着去抓。
    const url = turn === 1 ? firstUrl : /Next, fetch (\S+) and/.exec(body)?.[1]
    const callTool = turn <= 2
    res.setHeader('content-type', 'application/json').end(JSON.stringify({
      id: `msg_${turn}`,
      type: 'message',
      role: 'assistant',
      model: 'fake',
      content: callTool
        ? [{ type: 'tool_use', id: `toolu_${turn}`, name: 'fetch_url', input: { url } }]
        : [{ type: 'text', text: 'done' }],
      stop_reason: callTool ? 'tool_use' : 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const client = new Anthropic({
    apiKey: 'test',
    baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    maxRetries: 0,
  })
  const run = (fetchPage: (url: string) => Promise<Page>) =>
    client.beta.messages.toolRunner({
      model: 'claude-opus-5-6',
      max_tokens: 1000,
      max_iterations: 5,
      messages: [{ role: 'user', content: `Summarize ${firstUrl}` }],
      tools: [createFetchTool(fetchPage)],
    })
  return { requests, run }
}

test('模型被网页诱导去读内网：工具拒绝，密钥没有进入对话', async (t) => {
  const world = await startWorld(t)
  const safeFetch = createSafeFetch({ ...world.env, allowedPorts: [String(world.port)] })
  t.after(() => safeFetch.close())
  const { requests, run } = await startGullibleModel(t, world.at('public.test', '/injected'))
  await run(safeFetch)
  assert.equal(requests.length, 3)
  assert.match(requests[2]!, /not a public website/)
  assert.ok(!requests[2]!.includes(SECRET))
  assert.equal(world.internalHits(), 0)
})

test('反例：同样的诱导换个域名写法，密钥被发给了模型', async (t) => {
  const world = await startWorld(t)
  const { requests, run } = await startGullibleModel(t, world.at('public.test', '/injected'))
  await run(async (url) => ({
    url,
    status: 200,
    truncated: false,
    // 攻击者把 IP 换成自己的域名，指向同一个内网地址。
    text: await checkTextOnly(url.replace('127.0.0.1', 'intranet.test'), world.env),
  }))
  assert.ok(requests[2]!.includes(SECRET))
})

test('意料之外的错误只给编号，内部信息留在日志里', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const tool = createFetchTool(async () => {
    throw new Error('connect ECONNREFUSED 10.0.0.5:5432')
  })
  const result = await tool.run({ url: 'https://example.com' })
  assert.match(String(result), /ref [0-9a-f]{8}/)
  assert.ok(!String(result).includes('10.0.0.5'))
  assert.equal(log.mock.callCount(), 1)
})
