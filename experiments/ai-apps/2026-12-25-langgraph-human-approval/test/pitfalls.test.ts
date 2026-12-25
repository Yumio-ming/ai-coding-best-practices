import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Command, MemorySaver, isInterrupted } from '@langchain/langgraph'
import { buildGraph } from '../src/graph.ts'
import { proposeInsideApproval, swallowedInterrupt } from '../src/pitfalls.ts'
import { fakeDeps, request, thread } from './fakes.ts'

const yes = { approved: true, by: '审批人' }

test('反例 1：人批准的是 80，实际退了 300', async () => {
  const { deps, payments } = fakeDeps([80, 300])
  const graph = proposeInsideApproval(deps, new MemorySaver())
  const paused = await graph.invoke(request, thread)
  assert.ok(isInterrupted<{ amount: number }>(paused))
  assert.equal(paused.__interrupt__[0]?.value?.amount, 80)

  await graph.invoke(new Command({ resume: yes }), thread)
  assert.equal(payments.all()[0]?.amount, 300)
})

test('反例 2：没有人批准，钱已经退了', async () => {
  const { deps, payments } = fakeDeps([])
  const result = await swallowedInterrupt(deps, new MemorySaver()).invoke(request, thread)
  assert.equal(isInterrupted(result), false)
  assert.equal(payments.all().length, 1)
})

test('反例 4：不带 ID 恢复，主管点两次就跳过了财务', async () => {
  const { deps, payments } = fakeDeps([800])
  const graph = buildGraph(deps, new MemorySaver())
  await graph.invoke(request, thread)
  await graph.invoke(new Command({ resume: yes }), thread)
  await graph.invoke(new Command({ resume: yes }), thread) // 同一个人又点了一次
  assert.equal(payments.all()[0]?.amount, 800)
})

test('注意：thread_id 写错时，恢复不报错，状态看着像还在等审批', async () => {
  const graph = buildGraph(fakeDeps([80]).deps, new MemorySaver())
  const result = await graph.invoke(new Command({ resume: yes }), { configurable: { thread_id: '写错了' } })
  assert.equal(result.status, 'pending')
  assert.equal(isInterrupted(result), false)
})
