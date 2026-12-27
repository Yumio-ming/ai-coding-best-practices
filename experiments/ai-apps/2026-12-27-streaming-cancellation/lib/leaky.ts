import type Anthropic from '@anthropic-ai/sdk'

/** 反例：看起来能用，但浏览器走了也不停，出错和说完也分不清。 */
export function leakyAnswer(client: Anthropic, question: string, onEnd: (text: string) => void) {
  const encoder = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = ''
      try {
        const stream = client.messages.stream({
          model: 'claude-opus-5-6',
          max_tokens: 16_000,
          messages: [{ role: 'user', content: question }],
        }) // 没有传 signal，也没有写 cancel()
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            text += event.delta.text
            try {
              controller.enqueue(encoder.encode(event.delta.text))
            } catch {} // 浏览器断开后 enqueue 会抛错，常见的“修法”是吞掉它
          }
        }
      } catch (error) {
        console.error(error)
      } finally {
        onEnd(text)
        try {
          controller.close() // 出错也正常关闭：浏览器以为说完了
        } catch {}
      }
    },
  })
}
