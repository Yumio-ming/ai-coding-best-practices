import type Anthropic from '@anthropic-ai/sdk'
import type { ChatEvent } from './protocol.ts'

export type Outcome = { status: 'complete' | 'cancelled' | 'failed'; text: string; error?: unknown }

type Options = {
  /** 浏览器断开时触发：Route Handler 里传 request.signal。 */
  signal: AbortSignal
  timeoutMs?: number
  /** 每次回答恰好调用一次，用来保存或记日志。 */
  onEnd: (outcome: Outcome) => void
}

export async function* answer(
  client: Anthropic,
  question: string,
  { signal, timeoutMs = 120_000, onEnd }: Options,
): AsyncGenerator<ChatEvent> {
  let text = ''
  // 默认当作取消：消费方提前退出时，代码会从 yield 直接跳到 finally。
  let outcome: Omit<Outcome, 'text'> = { status: 'cancelled' }

  try {
    const stream = client.messages.stream(
      {
        model: 'claude-opus-5-6',
        max_tokens: 16_000,
        messages: [{ role: 'user', content: question }],
      },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) },
    )

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        text += event.delta.text
        yield { type: 'text', text: event.delta.text }
      }
    }

    // 上游没发结束事件就断开时，这里会抛错，不会把半截回答当成完整的。
    const { stop_reason } = await stream.finalMessage()

    outcome = { status: 'complete' }
    yield { type: 'done', stopReason: stop_reason ?? 'unknown' }
  } catch (error) {
    if (signal.aborted) return // 用户已经离开，不是故障，也没人接收事件了
    outcome = { status: 'failed', error }
    yield { type: 'error', message: '回答中断了，请重试' } // 细节进日志，不发给浏览器
  } finally {
    onEnd({ ...outcome, text })
  }
}
