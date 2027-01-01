import type Anthropic from '@anthropic-ai/sdk'
import { oneShotRequest, type Shared } from './request.ts'

// 对同一份资料同时问多个问题：第一条开始回复后，缓存才可读，再发其余的。
// 问题很多时还要限制并发，见 bulk-requests 例子。
export async function askMany(client: Anthropic, shared: Shared, questions: string[]) {
  const [first, ...rest] = questions
  if (first === undefined) return []
  const stream = client.messages.stream(oneShotRequest(shared, first))
  await stream.emitted('streamEvent') // 只等第一个事件，不等整段回答；请求失败会在这里抛出
  return Promise.allSettled([
    stream.finalMessage(),
    ...rest.map((question) => client.messages.create(oneShotRequest(shared, question))),
  ])
}
