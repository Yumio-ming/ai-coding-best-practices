import type Anthropic from '@anthropic-ai/sdk'
import { actionFor } from './policy.ts'
import { buildRequest, Ticket } from './request.ts'

export type ExtractResult =
  | { status: 'ok'; ticket: Ticket }
  | { status: 'refused'; category: string | null }
  | { status: 'review'; reason: string }

const MAX_ATTEMPTS = 2

export async function extractTicket(
  client: Anthropic,
  email: string,
  maxTokens = 4096,
): Promise<ExtractResult> {
  let reason = 'unknown'

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // 用 create 而不是 parse：先看 stop_reason，再决定要不要解析。
    const message = await client.messages.create(buildRequest(email, maxTokens))
    reason = message.stop_reason ?? 'unknown'

    switch (actionFor(message.stop_reason)) {
      case 'use': {
        const ticket = parseTicket(message)
        return ticket ? { status: 'ok', ticket } : { status: 'review', reason: 'invalid_output' }
      }
      case 'refused':
        return { status: 'refused', category: message.stop_details?.category ?? null }
      case 'review':
        return { status: 'review', reason }
      case 'retry_larger':
        maxTokens *= 2
        break
      case 'retry':
        break // 丢弃这次输出，原样重发，不把它放进对话历史
    }
  }

  return { status: 'review', reason }
}

function parseTicket(message: Anthropic.Message): Ticket | null {
  const text = message.content.filter((block) => block.type === 'text').at(-1)?.text
  if (text === undefined) return null
  try {
    return Ticket.parse(JSON.parse(text))
  } catch {
    return null
  }
}
