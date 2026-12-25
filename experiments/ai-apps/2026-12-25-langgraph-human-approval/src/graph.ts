import {
  END,
  ReducedValue,
  START,
  StateGraph,
  StateSchema,
  interrupt,
  type BaseCheckpointSaver,
} from '@langchain/langgraph'
import { z } from 'zod'
import { FINANCE_LIMIT, type Deps } from './deps.ts'

export const Decision = z.object({ approved: z.boolean(), by: z.string().min(1) })
export type Decision = z.infer<typeof Decision>

/** 展示给审批人的内容。 */
export type Ask = { step: 'lead' | 'finance'; orderId: string; amount: number; reason: string }

export const State = new StateSchema({
  requestId: z.string(), // 这次退款申请的编号，由调用方生成
  orderId: z.string(),
  message: z.string(),
  amount: z.number().default(0),
  reason: z.string().default(''),
  approved: z.boolean().default(false),
  // 两道审批都会写，用追加，才能留下每一位审批人。
  approvers: new ReducedValue(z.array(z.string()).default(() => []), {
    reducer: (left, right) => left.concat(right),
  }),
  status: z.enum(['pending', 'refunded', 'rejected', 'order_changed']).default('pending'),
})

type S = typeof State.State

/** 审批节点只做一件事：等人。恢复时它会从头再跑，所以前面不放模型调用和副作用。 */
const approval = (step: Ask['step']) => (s: S) => {
  const ask: Ask = { step, orderId: s.orderId, amount: s.amount, reason: s.reason }
  const { approved, by } = interrupt<Ask, Decision>(ask, { responseSchema: Decision })
  return { approved, approvers: [by] }
}

export function buildGraph(deps: Deps, checkpointer: BaseCheckpointSaver) {
  return new StateGraph(State)
    // 模型的提议先存档。人看到的金额，就是之后执行的金额。
    .addNode('propose', (s) => deps.propose({ orderId: s.orderId, message: s.message }))
    .addNode('leadApproval', approval('lead'))
    .addNode('financeApproval', approval('finance'))
    .addNode('refund', async (s) => {
      // 键来自已经存档的状态，崩溃后重跑仍是同一个键。
      const key = `refund:${s.requestId}`
      // 先查自己是否退过，再查订单。反过来，重跑时会把自己的退款误认成“订单变了”。
      if (!(await deps.findRefund(key))) {
        if ((await deps.refundable(s.orderId)) < s.amount) return { status: 'order_changed' as const }
        await deps.refund({ orderId: s.orderId, amount: s.amount, key })
      }
      return { status: 'refunded' as const }
    })
    .addNode('reject', () => ({ status: 'rejected' as const }))
    .addEdge(START, 'propose')
    .addEdge('propose', 'leadApproval')
    .addConditionalEdges(
      'leadApproval',
      (s) => (!s.approved ? 'reject' : s.amount > FINANCE_LIMIT ? 'financeApproval' : 'refund'),
      ['reject', 'financeApproval', 'refund'],
    )
    .addConditionalEdges('financeApproval', (s) => (s.approved ? 'refund' : 'reject'), ['reject', 'refund'])
    .addEdge('refund', END)
    .addEdge('reject', END)
    .compile({ checkpointer })
}

export type RefundGraph = ReturnType<typeof buildGraph>
