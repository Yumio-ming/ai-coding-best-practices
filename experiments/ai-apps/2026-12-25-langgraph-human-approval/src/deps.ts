export type Proposal = { amount: number; reason: string }

/** 外部依赖全部从这里传入：真实项目接模型和支付服务，测试接假实现。 */
export type Deps = {
  propose: (input: { orderId: string; message: string }) => Promise<Proposal>
  /** 订单现在还能退多少。 */
  refundable: (orderId: string) => Promise<number>
  /** 按幂等键查退款；没退过返回 undefined。 */
  findRefund: (key: string) => Promise<{ amount: number } | undefined>
  /** 支付服务必须支持幂等键：同一个键只退一次。 */
  refund: (input: { orderId: string; amount: number; key: string }) => Promise<void>
}

/** 超过这个金额，还要财务再批一次。 */
export const FINANCE_LIMIT = 500
