// 推荐：期望值来自规则，不是从代码的输出抄来的；每条规则都测边界两侧。
import { describe, expect, test } from 'vitest'
import { refund } from '../src/refund.ts'

const order = { paidCents: 10_000, refundedCents: 0, daysSinceDelivery: 5, opened: false }

describe('amount', () => {
  test.each([0, -1, 1.5, Number.NaN])('rejects %s', (cents) => {
    expect(refund(order, cents)).toEqual({ ok: false, reason: 'invalid-amount' })
  })
  test('accepts one cent', () => {
    expect(refund(order, 1)).toEqual({ ok: true, cents: 1 })
  })
})

describe('deadline', () => {
  test('accepts day 30', () => {
    expect(refund({ ...order, daysSinceDelivery: 30 }, 1_000)).toEqual({ ok: true, cents: 1_000 })
  })
  test('rejects day 31', () => {
    expect(refund({ ...order, daysSinceDelivery: 31 }, 1_000)).toEqual({ ok: false, reason: 'too-late' })
  })
})

describe('remaining amount', () => {
  const partlyRefunded = { ...order, refundedCents: 4_000 }
  test('accepts exactly what is left', () => {
    expect(refund(partlyRefunded, 6_000)).toEqual({ ok: true, cents: 6_000 })
  })
  test('rejects one cent more', () => {
    expect(refund(partlyRefunded, 6_001)).toEqual({ ok: false, reason: 'exceeds-remaining' })
  })
})

test('opened items pay a 10% fee, rounded down', () => {
  expect(refund({ ...order, opened: true }, 1_009)).toEqual({ ok: true, cents: 909 })
})
