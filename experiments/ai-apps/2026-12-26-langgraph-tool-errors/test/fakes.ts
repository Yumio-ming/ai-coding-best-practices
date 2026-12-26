import { AIMessage } from 'langchain'
import { fakeModel } from '@langchain/core/testing'
import { TransientError, type Deps } from '../src/deps.ts'

type Call = { name: string; args: Record<string, unknown> }

/** 按顺序回答：字符串是最终回答，数组是要调用的工具。每次调用的 ID 都不同，和真实模型一样。 */
export function scripted(...steps: (string | Call[])[]) {
  const model = fakeModel()
  let id = 0
  for (const step of steps) {
    if (typeof step === 'string') model.respond(new AIMessage(step))
    else model.respond(new AIMessage({ content: '', tool_calls: step.map((call) => ({ ...call, id: `call-${++id}` })) }))
  }
  return model
}

export const listOrders: Call = { name: 'list_orders', args: {} }
export const createTicket = (orderId: unknown, issue = '屏幕碎了'): Call => ({ name: 'create_ticket', args: { orderId, issue } })

/**
 * lostReplies：工单已经建好，但前几次的响应丢了，调用方只看到超时。
 * listError：查订单时抛出的错误；返回 undefined 就正常。
 */
export function fakeDeps({ lostReplies = 0, listError = (_call: number): Error | undefined => undefined } = {}) {
  const tickets = new Map<string, string>()
  const calls = { listOrders: 0, createTicket: 0 }
  const reported: unknown[] = []
  const deps: Deps = {
    listOrders: async () => {
      const error = listError(++calls.listOrders)
      if (error) throw error
      return [{ id: 'o1', item: '手机' }]
    },
    createTicket: async ({ key }) => {
      const ticketId = tickets.get(key) ?? `T${tickets.size + 1}`
      tickets.set(key, ticketId)
      if (++calls.createTicket <= lostReplies) throw new TransientError('timeout after 5000ms')
      return { ticketId }
    },
    report: (error) => reported.push(error),
  }
  return { deps, tickets, calls, reported }
}
