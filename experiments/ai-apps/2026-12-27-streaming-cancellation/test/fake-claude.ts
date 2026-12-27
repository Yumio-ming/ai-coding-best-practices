import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

export type Script = {
  tokens: number
  /** 第一个字之前等多久，模拟模型在思考。 */
  thinkMs?: number
  /** 发完 tokens 之后怎么结束。默认正常结束。 */
  ending?: 'normal' | 'error' | 'silent'
}
/** 一次上游请求：发了几个字，对方是否提前断开。closed 在连接结束后完成。 */
export type Call = { sent: number; cancelled: boolean; closed: Promise<void> }

export const TOKEN = '字'
const GAP_MS = 10

// 本地假的 Claude API：按真实的 SSE 格式一个字一个字地发，并记录对方什么时候断开。
export async function fakeClaude() {
  const calls: Call[] = []
  let script: Script = { tokens: 3 }

  const server = createServer(async (req, res) => {
    const { tokens, thinkMs = 0, ending = 'normal' } = script
    const call: Call = { sent: 0, cancelled: false, closed: once(res, 'close').then(() => {}) }
    res.once('close', () => (call.cancelled = !res.writableFinished))
    calls.push(call)
    req.resume()

    const send = (type: string, data: object) =>
      res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)

    res.writeHead(200, { 'content-type': 'text/event-stream' })
    send('message_start', {
      message: {
        id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [],
        stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
      },
    })
    await sleep(thinkMs)
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
    while (call.sent < tokens && !res.destroyed) {
      send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: TOKEN } })
      call.sent++
      await sleep(GAP_MS)
    }
    if (res.destroyed) return
    if (ending === 'error') send('error', { error: { type: 'overloaded_error', message: 'internal-detail' } })
    if (ending === 'normal') {
      send('content_block_stop', { index: 0 })
      send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: tokens } })
      send('message_stop', {})
    }
    res.end() // silent：没有任何说明就正常关闭连接
  })

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    calls,
    play: (next: Script) => void (script = next),
    close: () => { server.closeAllConnections(); server.close() },
  }
}
