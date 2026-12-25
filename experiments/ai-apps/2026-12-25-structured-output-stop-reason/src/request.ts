import type Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import * as z from 'zod/v4'

export const Ticket = z.object({
  title: z.string(),
  priority: z.enum(['low', 'normal', 'high']),
  // 原文可能没有订单号：保持必填但允许 null，免得模型编一个。
  orderId: z.string().nullable(),
})
export type Ticket = z.infer<typeof Ticket>

export function buildRequest(email: string, maxTokens: number) {
  return {
    model: 'claude-sonnet-5-6',
    max_tokens: maxTokens, // 思考也占用这个额度
    messages: [{ role: 'user', content: `把这封客户邮件整理成工单：\n\n${email}` }],
    output_config: { format: zodOutputFormat(Ticket) },
  } satisfies Anthropic.MessageCreateParamsNonStreaming
}
