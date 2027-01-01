import type Anthropic from '@anthropic-ai/sdk'

// 相对普通输入价的倍数：Opus 5.6，查阅于 2027-01-01。换模型要重查，命中价各不相同。
const PRICE = { write5m: 1.25, write1h: 2, read: 0.05 }

// input_tokens 只是最后一个断点之后的部分，三项相加才是完整输入。
export function summarizeInput(usage: Anthropic.Usage) {
  const read = usage.cache_read_input_tokens ?? 0
  const written = usage.cache_creation_input_tokens ?? 0
  const write1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0
  const total = usage.input_tokens + written + read
  const cost = usage.input_tokens + (written - write1h) * PRICE.write5m + write1h * PRICE.write1h + read * PRICE.read
  return { total, read, written, cost, hitRate: total === 0 ? 0 : read / total }
}
