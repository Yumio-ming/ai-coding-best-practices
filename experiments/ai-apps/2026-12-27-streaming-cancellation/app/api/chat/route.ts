import Anthropic from '@anthropic-ai/sdk'
import { answer } from '../../../lib/answer.ts'
import { toNdjson } from '../../../lib/ndjson.ts'

// 示例省略了登录和限流，真实项目必须加：这个接口每次调用都花钱。
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null)
  const question = body && typeof body === 'object' && 'question' in body ? body.question : null
  if (typeof question !== 'string' || !question.trim() || question.length > 2000) {
    return Response.json({ message: '问题不能为空，最多 2000 字' }, { status: 400 })
  }

  const events = answer(new Anthropic(), question, {
    signal: request.signal,
    onEnd: ({ status, text, error }) => {
      console.log(JSON.stringify({ route: 'chat', status, chars: text.length }))
      if (error) console.error(error)
    },
  })

  return new Response(toNdjson(events), {
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-accel-buffering': 'no', // 让 Nginx 不要攒着再发
    },
  })
}
