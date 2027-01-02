export type Order = {
  paidCents: number
  refundedCents: number
  daysSinceDelivery: number
  opened: boolean
}

export type RefundResult =
  | { ok: true; cents: number }
  | { ok: false; reason: 'invalid-amount' | 'too-late' | 'exceeds-remaining' }

// 规则：签收后 30 天内（含第 30 天）可退；不能超过剩余金额；拆封的商品扣 10% 手续费，不足 1 分的部分不收。
export function refund(order: Order, requestedCents: number): RefundResult {
  if (!Number.isSafeInteger(requestedCents) || requestedCents <= 0) {
    return { ok: false, reason: 'invalid-amount' }
  }
  if (order.daysSinceDelivery > 30) {
    return { ok: false, reason: 'too-late' }
  }
  if (requestedCents > order.paidCents - order.refundedCents) {
    return { ok: false, reason: 'exceeds-remaining' }
  }
  const feeCents = order.opened ? Math.floor(requestedCents / 10) : 0
  return { ok: true, cents: requestedCents - feeCents }
}
