// 服务器：每个工具的实现。参数和返回值的类型都来自 catalog。
import type { ToolInput, ToolName, ToolOutput } from './catalog.ts'

export interface OrderRow {
  orderId: string
  customerId: string
  status: 'paid' | 'shipped' | 'refunded'
  totalCents: number
  internalNote: string
}
/** 当前登录用户，由服务器给出，不让模型填。 */
export interface Context {
  customerId: string
  orders: OrderRow[]
}
export type Handlers = { [N in ToolName]: (input: ToolInput[N], ctx: Context) => Promise<ToolOutput[N]> }

/** 可以原样告诉模型的错误。其他错误只记日志。 */
export class ToolRefusal extends Error {}

export const handlers: Handlers = {
  get_order: async ({ orderId }, ctx) => {
    const row = ctx.orders.find((o) => o.orderId === orderId && o.customerId === ctx.customerId)
    if (!row) throw new ToolRefusal('No such order.')
    return row // 整行返回也能编译。多余的 internalNote 由 output.parse 去掉。
  },
  list_orders: async ({ limit }, ctx) => ({
    orders: ctx.orders.filter((o) => o.customerId === ctx.customerId).slice(0, limit),
  }),
}
