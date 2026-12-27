import Anthropic from '@anthropic-ai/sdk'
import { leakyAnswer } from '../../../lib/leaky.ts'

// 反例，不要照抄。
export async function POST(request: Request) {
  const { question } = await request.json()
  const body = leakyAnswer(new Anthropic(), question, (text) =>
    console.log(JSON.stringify({ route: 'chat-leaky', status: 'complete', chars: text.length })),
  )
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
}
