import { tool, type ToolRuntime } from 'langchain'
import { z } from 'zod'
import { ModelFixableError, type Deps } from './deps.ts'

/** 由服务端填写，模型看不到也改不了。 */
export const Context = z.object({
  customerId: z.string(), // 来自登录身份
  requestId: z.string(), // 用户这次提问的编号，重试时不变
})
export type Context = z.infer<typeof Context>
type Runtime = ToolRuntime<unknown, typeof Context>

const CreateTicket = z.object({ orderId: z.string(), issue: z.string().min(1) })

export function buildTools(deps: Deps) {
  const listOrders = tool(
    async (_input, runtime: Runtime) => JSON.stringify(await deps.listOrders(runtime.context.customerId)),
    { name: 'list_orders', description: '列出当前客户的订单', schema: z.object({}) },
  )

  const createTicket = tool(
    async ({ orderId, issue }: z.infer<typeof CreateTicket>, runtime: Runtime) => {
      const { customerId, requestId } = runtime.context
      const orders = await deps.listOrders(customerId)
      // 说清哪里不对、下一步做什么，模型才改得对。
      if (!orders.some((order) => order.id === orderId)) {
        throw new ModelFixableError(`当前客户没有订单 ${orderId}。先用 list_orders 查到正确的订单号。`)
      }
      // 不用 tool_call_id 做键：模型自己再调一次时，它会变。
      const { ticketId } = await deps.createTicket({ orderId, issue, key: `ticket:${requestId}:${orderId}` })
      return `已建工单 ${ticketId}`
    },
    { name: 'create_ticket', description: '为一个订单创建售后工单', schema: CreateTicket },
  )

  return [listOrders, createTicket]
}
