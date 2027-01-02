import type Anthropic from '@anthropic-ai/sdk'
import { currentContext } from './context.ts'
import type { Log } from './log.ts'

type Tokens = { inputTokens: number; outputTokens: number; complete: boolean }

// 所有模型调用都从这里走，所以只有这一处需要记用量。
export function createAi(client: Anthropic, log: Log) {
  function record(purpose: string, tokens: Tokens) {
    log('ai_call', { purpose, ...tokens })
    const usage = currentContext()?.usage
    // 统计出错不该让用户的请求失败，但必须能被发现。
    if (!usage) return log('usage_without_request', { purpose, ...tokens })
    usage.inputTokens += tokens.inputTokens
    usage.outputTokens += tokens.outputTokens
    usage.complete &&= tokens.complete
  }

  return {
    async ask(purpose: string, prompt: string): Promise<string> {
      const message = await client.messages.create({
        model: 'claude-sonnet-5-6',
        max_tokens: 2048,
        output_config: { effort: 'low' },
        messages: [{ role: 'user', content: prompt }],
      })
      record(purpose, { inputTokens: totalInput(message.usage), outputTokens: message.usage.output_tokens, complete: true })
      return message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
    },

    async *stream(purpose: string, prompt: string, signal: AbortSignal): AsyncGenerator<string, void, void> {
      const tokens: Tokens = { inputTokens: 0, outputTokens: 0, complete: false }
      try {
        const stream = client.messages.stream(
          { model: 'claude-opus-5-6', max_tokens: 16_000, messages: [{ role: 'user', content: prompt }] },
          { signal },
        )
        for await (const event of stream) {
          if (event.type === 'message_start') tokens.inputTokens = totalInput(event.message.usage)
          // 这里的 output_tokens 是累计值，直接覆盖，不要相加。
          if (event.type === 'message_delta') tokens.outputTokens = event.usage.output_tokens
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text
        }
        await stream.finalMessage() // 上游没说完就断开时，在这里抛错
        tokens.complete = true
      } finally {
        // 用户中途离开也要记：输入已经计费，输出的准确数字拿不到，所以标成不完整。
        record(purpose, tokens)
      }
    },
  }
}

// input_tokens 不含缓存部分，三项相加才是全部输入。
function totalInput(usage: Anthropic.Usage) {
  return usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0)
}
