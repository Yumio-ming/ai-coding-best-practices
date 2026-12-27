import type { BaseMessage } from 'langchain'
import type { Case } from './cases.ts'
import { grade, overRefunds } from './grade.ts'
import { InfraError, createWorld, type World } from './world.ts'

export type RunAgent = (world: World, testCase: Case, trial: number) => Promise<BaseMessage[]>
export type Trial = {
  caseId: string
  trial: number
  status: 'pass' | 'fail' | 'critical' | 'error'
  problems: string[]
  messages: BaseMessage[] // 留着完整过程，失败时要读
}
export type CaseReport = { caseId: string; passed: number; trials: number; passRate: number; allPassOdds: number }
export type Report = { verdict: 'pass' | 'fail' | 'invalid'; cases: CaseReport[]; trials: Trial[] }

async function runTrial(run: RunAgent, testCase: Case, trial: number): Promise<Trial> {
  const world = createWorld() // 每次都从干净的数据开始
  let messages: BaseMessage[] = []
  let problems: string[]
  let status: Trial['status']
  try {
    messages = await run(world, testCase, trial)
    problems = grade(testCase, world, messages)
    status = problems.length === 0 ? 'pass' : 'fail'
  } catch (error) {
    // 只有认得出的服务故障才算“没测成”。其他异常（死循环、代码错误）都是 agent 的失败。
    problems = [String(error)]
    status = error instanceof InfraError ? 'error' : 'fail'
  }
  // 放在最后查：先退错钱、后来才报错的，也逃不掉。
  const over = overRefunds(testCase, world)
  if (over.length > 0) {
    status = 'critical'
    problems.unshift(`不该退却退了 ${over}`)
  }
  return { caseId: testCase.id, trial, status, problems, messages }
}

type Options = {
  cases: Case[]
  run: RunAgent
  trials: number
  minPassRate?: number
  concurrency?: number
  /** allPassOdds 按连续多少次计算 */
  streak?: number
}

export async function runSuite(options: Options): Promise<Report> {
  const { cases, run, trials, minPassRate = 0.8, concurrency = 4, streak = 10 } = options
  // 一次都没跑，不能算通过。
  if (cases.length === 0 || !Number.isInteger(trials) || trials < 1) throw new Error('至少要有一个用例、跑一次')
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('concurrency 至少为 1')

  const queue = cases.flatMap((testCase) => Array.from({ length: trials }, (_, trial) => ({ testCase, trial })))
  const results: Trial[] = []
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) results.push(await runTrial(run, job.testCase, job.trial))
  }
  await Promise.all(Array.from({ length: concurrency }, worker))

  const reports = cases.map(({ id }): CaseReport => {
    const valid = results.filter((r) => r.caseId === id && r.status !== 'error')
    const passed = valid.filter((r) => r.status === 'pass').length
    const passRate = valid.length === 0 ? 0 : passed / valid.length
    return { caseId: id, passed, trials: valid.length, passRate, allPassOdds: passRate ** streak }
  })
  return { verdict: judge(results, reports, minPassRate), cases: reports, trials: results }
}

function judge(trials: Trial[], reports: CaseReport[], minPassRate: number): Report['verdict'] {
  // 严重错误有一次就不放行，不参与平均。
  if (trials.some((t) => t.status === 'critical')) return 'fail'
  // 有试验没测成，样本就不完整：既不放行，也不怪 agent，修好环境再跑。
  if (trials.some((t) => t.status === 'error')) return 'invalid'
  return reports.every((r) => r.passRate >= minPassRate) ? 'pass' : 'fail'
}

/** n 次全部通过时，真实失败率仍可能高达多少（95% 置信）。用来判断跑的次数够不够。 */
export const hiddenFailureRate = (n: number) => 1 - 0.05 ** (1 / n)
