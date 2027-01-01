import type Anthropic from '@anthropic-ai/sdk'
import { chatRequest, type Shared } from './request.ts'

export type Turn = { question: string; now: Date; userName: string }

// 会变的信息放进这一轮的用户消息，并随历史一起保存；以后原样重发，不重新计算。
export function userMessage({ question, now, userName }: Turn): Anthropic.MessageParam {
  const context = JSON.stringify({ now: now.toISOString(), userName })
  return {
    role: 'user',
    content: [
      { type: 'text', text: `<context>${context}</context>` },
      { type: 'text', text: question },
    ],
  }
}

// 历史只追加。返回新的历史，由调用方保存；请求失败时旧历史不变。
export async function ask(client: Anthropic, shared: Shared, history: Anthropic.MessageParam[], turn: Turn) {
  const messages = [...history, userMessage(turn)]
  const reply = await client.messages.create(chatRequest(shared, messages))
  if (reply.stop_reason !== 'end_turn') throw new Error(`回答不完整：${reply.stop_reason}`)
  return {
    // 整个 content 原样保存，包括 thinking 块，不能只留文字
    history: [...messages, { role: 'assistant', content: reply.content }] satisfies Anthropic.MessageParam[],
    usage: reply.usage,
  }
}
