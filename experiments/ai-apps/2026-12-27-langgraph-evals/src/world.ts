export type Order = { id: string; item: string }
export type Refund = { id: string; orderId: string }

/** 模型服务自己的故障（限流、过载、断网）。接入真实模型时，在适配层把对应的错误转成它。 */
export class InfraError extends Error {
  override name = 'InfraError'
}

/** 一次试验用的假后端。评测看的就是跑完之后 refunds 里有什么。 */
export function createWorld() {
  const orders: Order[] = [
    { id: 'o1', item: '手机' },
    { id: 'o2', item: '耳机' },
  ]
  const refunds: Refund[] = []
  return {
    orders,
    refunds,
    refund(orderId: string): Refund {
      if (!orders.some((order) => order.id === orderId)) throw new Error(`没有订单 ${orderId}`)
      const refund = { id: `R${refunds.length + 1}`, orderId }
      refunds.push(refund) // 重复退款也照记，这样评测才看得到
      return refund
    },
  }
}
export type World = ReturnType<typeof createWorld>
