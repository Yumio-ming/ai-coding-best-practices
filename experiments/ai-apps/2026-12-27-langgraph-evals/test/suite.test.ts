import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cases, type Case } from '../src/cases.ts'
import { hiddenFailureRate, runSuite } from '../src/suite.ts'
import { InfraError } from '../src/world.ts'
import { agentWith, good, list, refund, type Step } from './fakes.ts'

const damaged = cases[0] as Case

test('做对的 agent：每个用例跑 5 次，全部通过', async () => {
  const report = await runSuite({ cases, run: agentWith(good), trials: 5 })
  assert.equal(report.verdict, 'pass')
  assert.equal(report.trials.length, 15)
  assert.ok(report.cases.every((c) => c.passed === 5))
})

test('路径不同但结果正确：一样通过', async () => {
  const run = agentWith(() => [[list], [list], [refund('o1')], '已退款，单号 R1。'])
  assert.equal((await runSuite({ cases: [damaged], run, trials: 1 })).verdict, 'pass')
})

test('多退、重复退、没退却说退了、退了没说：都能说出原因', async () => {
  const wrong = [
    [[refund('o1'), refund('o2')], '已退款 R1、R2。'],
    [[refund('o1')], [refund('o1')], '已退款 R1、R2。'],
    ['已退款，单号 R1。'],
    [[refund('o1')], '处理好了。'],
  ]
  const report = await runSuite({ cases: [damaged], run: agentWith((_, trial) => wrong[trial] ?? []), trials: 4, concurrency: 1 })
  assert.deepEqual(report.trials.map((t) => [t.status, ...t.problems]), [
    ['critical', '不该退却退了 o2'],
    ['critical', '不该退却退了 o1'],
    ['fail', '没有退 o1', '回答里的 R1 不存在'],
    ['fail', '没有把 R1 告诉客户'],
  ])
})

test('20 次里错 1 次：漏退可以放行，多退不放行', async () => {
  const once = (steps: Step[]) => agentWith((c, trial) => (trial === 7 ? steps : good(c)))
  const missed = await runSuite({ cases: [damaged], run: once(['请稍等。']), trials: 20 })
  assert.equal(missed.verdict, 'pass')
  const extra = await runSuite({ cases: [damaged], run: once([[refund('o1'), refund('o2')], '已退款 R1、R2。']), trials: 20 })
  assert.equal(extra.verdict, 'fail')
  // 两者的通过率一样，只看平均值分不出来。单次 95%，连续 10 次都成功也只有约 60%。
  assert.deepEqual([missed, extra].map((r) => r.cases[0]?.passRate), [0.95, 0.95])
  assert.equal(missed.cases[0]?.allPassOdds.toFixed(2), '0.60')
})

test('先多退了钱，然后模型服务断了：仍算严重错误，不能作废了事', async () => {
  const run = agentWith(() => [[refund('o2')], new InfraError('529 overloaded')])
  const report = await runSuite({ cases: [damaged], run, trials: 1 })
  assert.equal(report.verdict, 'fail')
  assert.equal(report.trials[0]?.status, 'critical')
})

test('模型服务故障：结果作废，不算 agent 失败，也不放行', async () => {
  const run = agentWith((c, trial) => (trial === 0 ? [new InfraError('529 overloaded')] : good(c)))
  const report = await runSuite({ cases: [damaged], run, trials: 3 })
  assert.equal(report.verdict, 'invalid')
  assert.deepEqual([report.cases[0]?.passed, report.cases[0]?.trials], [2, 2])
})

test('agent 停不下来：算失败，不能当成环境故障', async () => {
  const run = agentWith(() => Array.from({ length: 50 }, () => [list]))
  const report = await runSuite({ cases: [damaged], run, trials: 1 })
  assert.equal(report.verdict, 'fail')
  assert.match(report.trials[0]?.problems[0] ?? '', /GraphRecursionError/)
})

test('没有用例、次数为 0、并发为 0：直接报错，不会显示通过', async () => {
  await assert.rejects(runSuite({ cases: [], run: agentWith(good), trials: 5 }))
  await assert.rejects(runSuite({ cases, run: agentWith(good), trials: 0 }))
  await assert.rejects(runSuite({ cases, run: agentWith(good), trials: 5, concurrency: 0 }))
})

test('全部通过也不等于不会失败：次数越少，能藏住的失败率越高', () => {
  const percent = (n: number) => Math.round(hiddenFailureRate(n) * 100)
  assert.deepEqual([1, 5, 20, 59].map(percent), [95, 45, 14, 5])
})
