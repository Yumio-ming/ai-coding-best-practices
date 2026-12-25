import Anthropic from '@anthropic-ai/sdk'
import { createServer } from 'node:http'
import { json } from 'node:stream/consumers'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'

export type Reply = { stop_reason: string; text: string; stop_details?: object }
type SentBody = { max_tokens: number; messages: unknown[]; output_config: { format: object } }

// 本地假服务：真实 SDK 发真实 HTTP，只有模型的回复是构造的。
export async function fakeApi(t: TestContext, replies: Reply[]) {
  const sent: SentBody[] = []
  const server = createServer(async (req, res) => {
    sent.push((await json(req)) as SentBody)
    const reply = replies[sent.length - 1]
    res.setHeader('content-type', 'application/json')
    if (!reply) {
      res.statusCode = 400
      res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'unexpected call' } }))
      return
    }
    res.end(JSON.stringify({
      id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-sonnet-5-6',
      content: [
        { type: 'thinking', thinking: '', signature: 'test' },
        { type: 'text', text: reply.text, citations: null },
      ],
      stop_reason: reply.stop_reason, stop_sequence: null, stop_details: reply.stop_details ?? null,
      usage: { input_tokens: 1, output_tokens: 1 },
    }))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const { port } = server.address() as AddressInfo
  const client = new Anthropic({ apiKey: 'test', baseURL: `http://127.0.0.1:${port}`, maxRetries: 0 })
  return { client, sent }
}

export const GOOD = '{"title":"包裹未送达","priority":"high","orderId":"A-17"}'
export const WRONG_ENUM = '{"title":"包裹未送达","priority":"critical","orderId":"A-17"}'
export const CUT_OFF = '{"title":"包裹未'
