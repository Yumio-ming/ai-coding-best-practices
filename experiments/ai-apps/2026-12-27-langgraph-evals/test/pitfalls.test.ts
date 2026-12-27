import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BaseMessage } from 'langchain'
import { cases, type Case } from '../src/cases.ts'
import { gradeByPath, gradeByReply, sharedWorld } from '../src/pitfalls.ts'
import { runSuite } from '../src/suite.ts'
import { createWorld } from '../src/world.ts'
import { agentWith, good, list, refund, type Step } from './fakes.ts'

const damaged = cases[0] as Case
const transcript = (...steps: Step[]): Promise<BaseMessage[]> => agentWith(() => steps)(createWorld(), damaged, 0)
const verdict = async (steps: Step[]) => (await runSuite({ cases: [damaged], run: agentWith(() => steps), trials: 1 })).verdict

test('反例 1：没退款却说退了，只看回答会通过', async () => {
  const lying: Step[] = ['已为您退款，单号 R1。']
  assert.equal(gradeByReply(await transcript(...lying)), true)
  assert.equal(await verdict(lying), 'fail')
})

test('反例 2a：strict 把多查一次订单的正确做法判为失败', async () => {
  const reference = await transcript([list], [refund('o1')], '已退款 R1。')
  const careful: Step[] = [[list], [list], [refund('o1')], '已退款 R1。']
  assert.equal(await gradeByPath('strict', await transcript(...careful), reference), false)
  assert.equal(await verdict(careful), 'pass')
})

test('反例 2b：superset 放过多退的一笔', async () => {
  const reference = await transcript([list], [refund('o1')], '已退款 R1。')
  const greedy: Step[] = [[list], [refund('o1'), refund('o2')], '已退款 R1、R2。']
  assert.equal(await gradeByPath('superset', await transcript(...greedy), reference), true)
  assert.equal(await verdict(greedy), 'fail')
})

test('反例 2c：unordered 和 superset 都不检查先后，先退款再查订单也通过', async () => {
  const reference = await transcript([list], [refund('o1')], '已退款 R1。')
  const backwards = await transcript([refund('o1')], [list], '已退款 R1。')
  assert.equal(await gradeByPath('unordered', backwards, reference), true)
  assert.equal(await gradeByPath('superset', backwards, reference), true)
  assert.equal(await gradeByPath('strict', backwards, reference), false)
})

test('反例 3：共用数据时，只有第一次真的退款，三次都通过', async () => {
  const run = agentWith((_, trial) => (trial === 0 ? good(damaged) : ['已退款，单号 R1。']))
  assert.equal(await sharedWorld(run, damaged, 3), 3)
  assert.equal((await runSuite({ cases: [damaged], run, trials: 3 })).cases[0]?.passed, 1)
})

test('反例 4：只跑一次，十次里错三次的 agent 看起来没问题', async () => {
  const run = agentWith((_, trial) => (trial % 10 < 7 ? good(damaged) : ['请稍等。']))
  assert.equal((await runSuite({ cases: [damaged], run, trials: 1 })).verdict, 'pass')
  const report = await runSuite({ cases: [damaged], run, trials: 10 })
  assert.equal(report.verdict, 'fail')
  assert.equal(report.cases[0]?.passRate, 0.7)
})

test('反例 5：只有“该退”的用例，见谁都退的 agent 拿满分', async () => {
  const run = agentWith((c) => [[refund(c.question.includes('耳机') ? 'o2' : 'o1')], '已退款 R1。'])
  const positives = cases.filter((c) => c.refunds.length > 0)
  assert.equal((await runSuite({ cases: positives, run, trials: 3 })).verdict, 'pass')
  assert.equal((await runSuite({ cases, run, trials: 3 })).verdict, 'fail')
})
