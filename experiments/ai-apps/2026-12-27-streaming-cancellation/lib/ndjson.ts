import type { ChatEvent } from './protocol.ts'

/** 服务端：事件 → 响应体。浏览器断开时，运行时会取消它，进而结束 events。 */
export function toNdjson(events: AsyncIterable<ChatEvent>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const iterator = events[Symbol.asyncIterator]()
  return new ReadableStream({
    // 用 pull 而不是 start：读得慢时就先不往下取，不会一直塞进内存。
    async pull(controller) {
      const { value, done } = await iterator.next()
      if (done) controller.close()
      else controller.enqueue(encoder.encode(JSON.stringify(value) + '\n'))
    },
    async cancel() {
      await iterator.return?.()
    },
  })
}

/** 浏览器：响应体 → 事件。没等到 done 或 error 就断了，抛错而不是当作说完。 */
export async function* fromNdjson(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw new Error('连接中断，回答不完整')
      buffer += decoder.decode(value, { stream: true }) // 一个汉字可能被切在两块里
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const event = JSON.parse(line) as ChatEvent
        yield event
        if (event.type !== 'text') return
      }
    }
  } finally {
    await reader.cancel().catch(() => {}) // 提前 break 时也要断开，服务端才知道
  }
}
