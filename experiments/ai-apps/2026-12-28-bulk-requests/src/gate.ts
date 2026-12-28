import type { Middleware } from '@anthropic-ai/sdk'
import { setTimeout as sleep } from 'node:timers/promises'

// 所有请求共用一个闸门：任何一个收到 429，大家一起等。
// 重试仍由 SDK 负责。中间件在每次尝试前都会执行，而且等待时间不算进请求超时。
export function pauseTogether(): Middleware {
  let pausedUntil = 0

  return async (request, next, ctx) => {
    // 用循环：等待期间，别的请求可能又把时间往后推了。
    while (pausedUntil > Date.now()) await sleep(pausedUntil - Date.now())

    const response = await next(request)
    if (response.status !== 429) return response

    const seconds = Number(response.headers.get('retry-after'))
    if (seconds > 0) {
      pausedUntil = Math.max(pausedUntil, Date.now() + seconds * 1000)
      return response
    }

    // 月度支出上限也是 429，但重试到下个月才会成功：告诉 SDK 别重试。
    const body = await ctx.parse<{ error?: { details?: { error_code?: string } } }>(response)
    if (body?.error?.details?.error_code !== 'enforced_spend_limit_reached') return response
    const headers = new Headers(response.headers)
    headers.set('x-should-retry', 'false')
    return new Response(response.body, { status: response.status, headers })
  }
}
