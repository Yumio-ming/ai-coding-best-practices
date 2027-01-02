// 反例：AI 常写出的测试。每一行、每个分支都执行到了，但几乎没有检查结果。
import { expect, test } from 'vitest'
import { refund } from '../src/refund.ts'

const order = { paidCents: 10_000, refundedCents: 0, daysSinceDelivery: 5, opened: false }

test('refunds an order', () => {
  expect(refund(order, 1_000)).toBeDefined()
})

test('handles opened items', () => {
  expect(refund({ ...order, opened: true }, 1_000).ok).toBe(true)
})

test('handles invalid amounts', () => {
  expect(refund(order, -1).ok).toBe(false)
  expect(refund(order, 1.5)).toBeTruthy()
})

test('handles late requests', () => {
  expect(refund({ ...order, daysSinceDelivery: 90 }, 1_000)).toHaveProperty('ok')
})

test('handles excessive amounts', () => {
  expect(() => refund(order, 99_999)).not.toThrow()
})
