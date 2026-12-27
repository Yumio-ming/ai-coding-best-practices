// 反例，不要照抄。
import { createTrajectoryMatchEvaluator, type TrajectoryMatchMode } from 'agentevals'
import type { BaseMessage } from 'langchain'
import type { Case } from './cases.ts'
import { grade, overRefunds } from './grade.ts'
import type { RunAgent } from './suite.ts'
import { createWorld } from './world.ts'

/** 反例 1：只看最后一句话。agent 没退款却说退了，也算通过。 */
export const gradeByReply = (messages: BaseMessage[]) => /已.*退款/.test(messages.at(-1)?.text ?? '')

/** 反例 2：只和一条标准路径比较，不看数据。 */
export async function gradeByPath(mode: TrajectoryMatchMode, outputs: BaseMessage[], referenceOutputs: BaseMessage[]) {
  const evaluate = createTrajectoryMatchEvaluator({ trajectoryMatchMode: mode })
  return (await evaluate({ outputs, referenceOutputs })).score
}

/** 反例 3：几次试验共用一份数据。前一次留下的退款，会让后一次白白通过。 */
export async function sharedWorld(run: RunAgent, testCase: Case, trials: number) {
  const world = createWorld()
  let passed = 0
  for (let trial = 0; trial < trials; trial++) {
    const problems = grade(testCase, world, await run(world, testCase, trial))
    if (problems.length === 0 && overRefunds(testCase, world).length === 0) passed++
  }
  return passed
}
