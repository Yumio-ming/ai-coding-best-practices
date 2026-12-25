import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { Deps } from '../src/deps.ts'

type Refund = { orderId: string; amount: number; key: string }

/** 假支付服务：同一个键只退一次。传入文件名时，记录可以跨进程保留。 */
export function fakePayments(total: number, file?: string) {
  const memory: Refund[] = []
  const all = (): Refund[] => (file ? (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []) : memory)
  return {
    all,
    find: (key: string) => all().find((r) => r.key === key),
    refundable: (orderId: string) =>
      total - all().filter((r) => r.orderId === orderId).reduce((sum, r) => sum + r.amount, 0),
    refund(refund: Refund) {
      if (all().some((r) => r.key === refund.key)) return
      if (file) writeFileSync(file, JSON.stringify([...all(), refund]))
      else memory.push(refund)
    },
  }
}

/** amounts 是模型每次被调用时依次给出的金额。 */
export function fakeDeps(amounts: number[], payments = fakePayments(1000)) {
  const calls = { propose: 0, refund: 0 }
  const deps: Deps = {
    propose: async () => ({ amount: amounts[calls.propose++] ?? 0, reason: '商品破损' }),
    refundable: async (orderId) => payments.refundable(orderId),
    findRefund: async (key) => payments.find(key),
    refund: async (input) => {
      calls.refund++
      payments.refund(input)
    },
  }
  return { deps, calls, payments }
}

export const request = { requestId: 'r1', orderId: 'o1', message: '收到时已经碎了' }
export const thread = { configurable: { thread_id: 'r1' } }
