import { createServer } from 'node:http'
import { json } from 'node:stream/consumers'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

export type Reply = { status?: number; headers?: Record<string, string>; error?: object; stop?: string; delay?: number }
type Call = { id: string; status: number }

// 本地假服务：真实 SDK 发真实 HTTP，只有回复是构造的。反馈内容就是条目的 id。
export async function fakeApi(t: TestContext, reply: (id: string, nth: number) => Reply = () => ({})) {
  const calls: Call[] = []
  const stats = { active: 0, peak: 0 }
  const server = createServer(async (req, res) => {
    const body = (await json(req)) as { messages: { content: string }[] }
    const id = body.messages[0]!.content.split('\n\n')[1]!
    const { status = 200, headers = {}, error, stop = 'end_turn', delay = 20 } = reply(id, calls.length + 1)
    calls.push({ id, status })
    stats.peak = Math.max(stats.peak, ++stats.active)
    await sleep(status === 200 ? delay : 0)
    stats.active--
    res.writeHead(status, { 'content-type': 'application/json', ...headers })
    res.end(JSON.stringify(status === 200
      ? {
          id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-sonnet-5-6',
          content: [{ type: 'text', text: `总结 ${id}`, citations: null }],
          stop_reason: stop, stop_sequence: null, stop_details: null,
          usage: { input_tokens: 1, output_tokens: 1 },
        }
      : { type: 'error', error: error ?? { type: 'api_error', message: 'test' } }))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const { port } = server.address() as AddressInfo
  const count = (id: string) => calls.filter((call) => call.id === id).length
  return { baseURL: `http://127.0.0.1:${port}`, calls, stats, count }
}

export const makeItems = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, text: `f${i}` }))

export const SPEND_CAP: Reply = {
  status: 429,
  error: {
    type: 'rate_limit_error', message: 'You have reached your API usage limits: ...',
    details: { error_code: 'enforced_spend_limit_reached' },
  },
}
export const OWN_LIMIT: Reply = {
  status: 400,
  error: { type: 'invalid_request_error', message: 'You have reached your specified API usage limits. ...' },
}
export const BAD_ITEM: Reply = { status: 400, error: { type: 'invalid_request_error', message: 'prompt is too long' } }
export const BUSY: Reply = {
  status: 429, headers: { 'retry-after': '1' }, error: { type: 'rate_limit_error', message: 'slow down' },
}
