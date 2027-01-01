import type Anthropic from '@anthropic-ai/sdk'
import { chatRequest, oneShotRequest, type Shared } from './request.ts'

type Messages = Anthropic.MessageParam[]

// 反例 1：把当前时间写进 system。前缀每次都变，每轮都按写入价重付一遍。
export function timeInSystem(shared: Shared, messages: Messages, now: Date) {
  return chatRequest({ ...shared, handbook: `当前时间：${now.toISOString()}\n${shared.handbook}` }, messages)
}

// 反例 2：工具按拿到的顺序直接用。
export function unsortedTools(shared: Shared, messages: Messages) {
  return { ...chatRequest(shared, messages), tools: shared.tools } satisfies Anthropic.MessageCreateParams
}

// 反例 3：只开自动缓存。断点落在每次都不同的问题上，公共部分从来没有单独写入过。
export function automaticOnly(shared: Shared, question: string) {
  return {
    ...oneShotRequest(shared, question),
    system: shared.handbook,
    cache_control: { type: 'ephemeral' },
  } satisfies Anthropic.MessageCreateParams
}

// 反例 4：只保留最近几条消息。窗口一滑动，第一条就变了，对话缓存每轮都失效。
export function slidingWindow(shared: Shared, messages: Messages, keep: number) {
  return chatRequest(shared, messages.slice(-keep))
}

// 反例 5：同时发出，谁也读不到别人还没写好的缓存。
export function askAllAtOnce(client: Anthropic, shared: Shared, questions: string[]) {
  return Promise.allSettled(questions.map((q) => client.messages.create(oneShotRequest(shared, q))))
}
