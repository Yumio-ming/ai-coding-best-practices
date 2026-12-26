/** 暂时性故障：超时、限流、5xx。只有这一类值得原样重试。接入真实服务时，在适配层把 HTTP 错误转成它。 */
export class TransientError extends Error {
  override name = 'TransientError'
}

/** 模型换个参数就能解决的错误。message 会原样交给模型，所以只写它该知道的内容。 */
export class ModelFixableError extends Error {
  override name = 'ModelFixableError'
}

export type Order = { id: string; item: string }

/** 外部依赖全部从这里传入：真实项目接订单和工单服务，测试接假实现。 */
export type Deps = {
  listOrders: (customerId: string) => Promise<Order[]>
  /** 工单服务必须支持幂等键：同一个键只建一张，重复调用返回原来那张。 */
  createTicket: (input: { orderId: string; issue: string; key: string }) => Promise<{ ticketId: string }>
  /** 意料之外的错误，完整内容送到日志或告警，不给模型看。 */
  report: (error: unknown, toolName: string) => void
}
