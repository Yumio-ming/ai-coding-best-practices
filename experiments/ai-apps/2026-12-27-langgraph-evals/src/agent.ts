import { HumanMessage, createAgent, tool, type BaseMessage } from 'langchain'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { z } from 'zod'
import type { World } from './world.ts'

/** 被评测的 agent：商品有质量问题才退款，单纯不想要了不退。这个判断由模型做，所以需要评测。 */
export async function runRefundAgent(model: BaseChatModel, world: World, question: string): Promise<BaseMessage[]> {
  const listOrders = tool(async () => JSON.stringify(world.orders), {
    name: 'list_orders',
    description: '列出当前客户的订单',
    schema: z.object({}),
  })
  const refund = tool(async ({ orderId }: { orderId: string }) => `已退款，退款单号 ${world.refund(orderId).id}`, {
    name: 'refund',
    description: '为一个订单退款',
    schema: z.object({ orderId: z.string() }),
  })
  const agent = createAgent({
    model,
    tools: [listOrders, refund],
    systemPrompt: '你是售后助手。商品有质量问题才退款；客户只是不想要了，就说明不能退。退款后把退款单号告诉客户。',
  })
  return (await agent.invoke({ messages: [new HumanMessage(question)] })).messages
}
