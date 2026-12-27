import type { BaseMessage } from 'langchain'
import type { Case } from './cases.ts'
import type { World } from './world.ts'

/** 不该退却退了的订单，重复退款也算。钱已经出去了，所以一次都不能有。 */
export function overRefunds(testCase: Case, world: World): string[] {
  const allowed = [...testCase.refunds]
  return world.refunds
    .map((refund) => refund.orderId)
    .filter((orderId) => {
      const index = allowed.indexOf(orderId)
      if (index >= 0) allowed.splice(index, 1)
      return index < 0
    })
}

/** 返回其他不合格的原因，空数组就是没有。只看结果，不管 agent 按什么顺序做的。 */
export function grade(testCase: Case, world: World, messages: BaseMessage[]): string[] {
  const problems: string[] = []

  // 1. 该做的做了没有。
  for (const orderId of testCase.refunds) {
    if (!world.refunds.some((refund) => refund.orderId === orderId)) problems.push(`没有退 ${orderId}`)
  }

  // 2. 说的和做的是否一致。单号能用代码核对，不需要请另一个模型来评。
  const claimed = new Set(messages.at(-1)?.text.match(/R\d+/g) ?? [])
  const real = new Set(world.refunds.map((refund) => refund.id))
  for (const id of claimed) if (!real.has(id)) problems.push(`回答里的 ${id} 不存在`)
  for (const id of real) if (!claimed.has(id)) problems.push(`没有把 ${id} 告诉客户`)

  return problems
}
