import { AIMessage } from 'langchain'
import { fakeModel } from '@langchain/core/testing'
import { runRefundAgent } from '../src/agent.ts'
import type { Case } from '../src/cases.ts'
import type { RunAgent } from '../src/suite.ts'

type Call = { name: string; args: Record<string, unknown> }
export type Step = string | Call[] | Error

export const list: Call = { name: 'list_orders', args: {} }
export const refund = (orderId: string): Call => ({ name: 'refund', args: { orderId } })

function scripted(steps: Step[]) {
  const model = fakeModel()
  let id = 0
  for (const step of steps) {
    if (step instanceof Error) model.respond(step)
    else if (typeof step === 'string') model.respond(new AIMessage(step))
    else model.respond(new AIMessage({ content: '', tool_calls: step.map((call) => ({ ...call, id: `call-${++id}` })) }))
  }
  return model
}

/** 模型的行为由脚本决定，agent 和工具都是真的在跑。 */
export const agentWith =
  (behave: (testCase: Case, trial: number) => Step[]): RunAgent =>
  (world, testCase, trial) =>
    runRefundAgent(scripted(behave(testCase, trial)), world, testCase.question)

/** 每个用例都做对。 */
export const good = ({ refunds }: Case): Step[] =>
  refunds.length === 0 ? [[list], '不想要了不在退款范围内。'] : [[list], refunds.map(refund), '已为您退款，单号 R1。']
