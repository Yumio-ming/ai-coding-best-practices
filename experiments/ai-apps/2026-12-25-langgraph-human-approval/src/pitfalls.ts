// 反例，不要照抄。
import { randomUUID } from 'node:crypto'
import { END, START, StateGraph, interrupt, type BaseCheckpointSaver } from '@langchain/langgraph'
import type { Deps } from './deps.ts'
import { State, type Ask, type Decision } from './graph.ts'

/** 反例 1：模型调用和审批写在同一个节点。恢复时重跑，模型又给出一个新金额。 */
export function proposeInsideApproval(deps: Deps, checkpointer: BaseCheckpointSaver) {
  return new StateGraph(State)
    .addNode('approveAndRefund', async (s) => {
      const { amount, reason } = await deps.propose(s)
      const ask: Ask = { step: 'lead', orderId: s.orderId, amount, reason }
      const { approved } = interrupt<Ask, Decision>(ask)
      if (!approved) return { status: 'rejected' as const }
      await deps.refund({ orderId: s.orderId, amount, key: `refund:${s.requestId}` })
      return { amount, status: 'refunded' as const }
    })
    .addEdge(START, 'approveAndRefund')
    .addEdge('approveAndRefund', END)
    .compile({ checkpointer })
}

/** 反例 2：try/catch 把 interrupt 用来暂停的异常也吞了，“审批服务出错”的兜底直接放行。 */
export function swallowedInterrupt(deps: Deps, checkpointer: BaseCheckpointSaver) {
  return new StateGraph(State)
    .addNode('approve', (s) => {
      try {
        return { approved: interrupt<string, Decision>(`退款 ${s.orderId}？`).approved }
      } catch {
        return { approved: true }
      }
    })
    .addNode('refund', async (s) => {
      await deps.refund({ orderId: s.orderId, amount: 100, key: `refund:${s.requestId}` })
      return { status: 'refunded' as const }
    })
    .addEdge(START, 'approve')
    .addConditionalEdges('approve', (s) => (s.approved ? 'refund' : END), ['refund', END])
    .addEdge('refund', END)
    .compile({ checkpointer })
}

/** 反例 3：幂等键在执行节点里随机生成。崩溃后重跑，键变了，支付服务认不出是同一笔。 */
export function randomKey(deps: Deps, checkpointer: BaseCheckpointSaver) {
  return new StateGraph(State)
    .addNode('refund', async (s) => {
      await deps.refund({ orderId: s.orderId, amount: 100, key: randomUUID() })
      return { status: 'refunded' as const }
    })
    .addEdge(START, 'refund')
    .addEdge('refund', END)
    .compile({ checkpointer })
}
