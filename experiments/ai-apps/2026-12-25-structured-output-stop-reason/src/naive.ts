// 反例，不要照抄。
import type Anthropic from '@anthropic-ai/sdk'
import { buildRequest, type Ticket } from './request.ts'

// 反例 1：不看 stop_reason，用 as 假装校验过。
export async function castTicket(client: Anthropic, email: string): Promise<Ticket> {
  const message = await client.messages.create(buildRequest(email, 4096))
  const block = message.content.find((b) => b.type === 'text')
  return JSON.parse(block?.text ?? '') as Ticket
}

// 反例 2：parse 会校验，但失败时只抛通用错误，拿不到 stop_reason，
// 调用方无法区分“被截断”“被拒绝”和“格式不符”。
export async function parseTicketDirectly(client: Anthropic, email: string) {
  const message = await client.messages.parse(buildRequest(email, 4096))
  return message.parsed_output
}
