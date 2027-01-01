import type Anthropic from '@anthropic-ai/sdk'
import { ask } from '../src/chat.ts'
import type { Shared } from '../src/request.ts'

const tool = (name: string): Anthropic.Tool => ({
  name, description: `${name} 的说明`, input_schema: { type: 'object', properties: { id: { type: 'string' } } },
})
export const shared: Shared = {
  handbook: '退货须在 30 天内提出。'.repeat(2_000), // 约 5500 个估算 token
  tools: [tool('search_orders'), tool('create_refund'), tool('get_customer')],
}
export const shuffled: Shared = { ...shared, tools: shared.tools.toReversed() }
export const turn = (n: number) => ({
  question: `第 ${n} 个问题：${'订单详情。'.repeat(40)}`, now: new Date(Date.UTC(2027, 0, 1, 9, n)), userName: '小林',
})
// 先用推荐写法聊几轮，得到一段真实的历史
export async function chat(client: Anthropic, turns: number, pick = (_n: number) => shared) {
  let history: Anthropic.MessageParam[] = []
  const usages: Anthropic.Usage[] = []
  for (let n = 1; n <= turns; n++) {
    const result = await ask(client, pick(n), history, turn(n))
    history = result.history
    usages.push(result.usage)
  }
  return { history, usages }
}
