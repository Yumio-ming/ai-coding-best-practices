import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'

export type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: Record<string, unknown> }

/** 假的 Claude API：第 n 次请求返回 reply(n)。只会照剧本回答，不会思考。 */
export async function fakeApi(t: TestContext, reply: (turn: number) => Block) {
  const requests: string[] = []
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const isMain = request.url?.startsWith('/v1/messages') && !request.url.includes('count_tokens') && body.includes('"name":"Write"')
    if (request.method !== 'POST' || !isMain) {
      response.writeHead(404, { 'content-type': 'application/json' })
      response.end('{"type":"error","error":{"type":"not_found_error","message":"not scripted"}}')
      return
    }
    requests.push(body)
    const turn = requests.length
    const block = reply(turn)
    const send = (event: { type: string; [key: string]: unknown }) => response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    send({
      type: 'message_start',
      message: { id: `msg_${turn}`, type: 'message', role: 'assistant', model: 'claude-sonnet-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } },
    })
    if (block.type === 'text') {
      send({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
      send({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: block.text } })
    } else {
      send({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `toolu_${turn}`, name: block.name, input: {} } })
      send({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } })
    }
    send({ type: 'content_block_stop', index: 0 })
    send({ type: 'message_delta', delta: { stop_reason: block.type === 'text' ? 'end_turn' : 'tool_use', stop_sequence: null }, usage: { output_tokens: 1 } })
    send({ type: 'message_stop' })
    response.end()
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests }
}
