// 反例，不要照抄。
import { createAgent, createMiddleware, modelCallLimitMiddleware, tool, toolRetryMiddleware } from 'langchain'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { BaseCheckpointSaver } from '@langchain/langgraph'
import { z } from 'zod'
import type { Deps } from './deps.ts'

const listOrders = (deps: Deps) =>
  tool(async () => JSON.stringify(await deps.listOrders('c1')), {
    name: 'list_orders',
    description: '列出订单',
    schema: z.object({}),
  })

/** 反例 1：什么都不配。工具的原始报错整段交给模型。 */
export const defaults = (model: BaseChatModel, deps: Deps) => createAgent({ model, tools: [listOrders(deps)] })

/** 反例 2：只加了一个计时中间件。工具一报错，整个 agent 跟着崩。 */
export function withTiming(model: BaseChatModel, deps: Deps, checkpointer: BaseCheckpointSaver) {
  const timing = createMiddleware({
    name: 'Timing',
    wrapToolCall: async (request, handler) => {
      const start = performance.now()
      const result = await handler(request)
      console.debug(request.toolCall.name, performance.now() - start)
      return result
    },
  })
  return createAgent({ model, tools: [listOrders(deps)], checkpointer, middleware: [timing] })
}

/** 反例 3：给写操作加重试，键却用 tool_call_id。自动重试没事，模型自己再调一次就重复了。 */
export function keyFromToolCall(model: BaseChatModel, deps: Deps) {
  const createTicket = tool(
    async ({ orderId, issue }: { orderId: string; issue: string }, runtime: { toolCallId: string }) =>
      (await deps.createTicket({ orderId, issue, key: runtime.toolCallId })).ticketId,
    {
      name: 'create_ticket',
      description: '创建工单',
      schema: z.object({ orderId: z.string(), issue: z.string() }),
    },
  )
  return createAgent({
    model,
    tools: [createTicket],
    middleware: [toolRetryMiddleware({ maxRetries: 2, initialDelayMs: 1 })],
  })
}

/** 反例 4：官方的 runLimit 加上 checkpointer（langchain 1.6.14）。触发一次后，这个会话再也用不了。 */
export const officialLimit = (model: BaseChatModel, deps: Deps, checkpointer: BaseCheckpointSaver) =>
  createAgent({
    model,
    tools: [listOrders(deps)],
    checkpointer,
    middleware: [modelCallLimitMiddleware({ runLimit: 2 })],
  })
