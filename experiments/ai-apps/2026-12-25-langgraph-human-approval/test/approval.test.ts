import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MemorySaver } from '@langchain/langgraph'
import { decide, pendingApproval } from '../src/approvals.ts'
import { buildGraph } from '../src/graph.ts'
import { fakeDeps, request, thread } from './fakes.ts'

const yes = { approved: true, by: '审批人' }

async function start(amount: number) {
  const fake = fakeDeps([amount, 999])
  const graph = buildGraph(fake.deps, new MemorySaver())
  await graph.invoke(request, thread)
  const pending = await pendingApproval(graph, 'r1')
  assert.ok(pending)
  return { ...fake, graph, pending }
}

test('批准前不退款；批准后按人看到的金额退，模型只调用一次', async () => {
  const { graph, pending, payments, calls } = await start(80)
  assert.deepEqual(payments.all(), [])
  assert.equal(pending.ask.amount, 80)

  assert.deepEqual(await decide(graph, 'r1', pending.id, yes), { ok: true, status: 'refunded' })
  assert.deepEqual(payments.all(), [{ orderId: 'o1', amount: 80, key: 'refund:r1' }])
  assert.equal(calls.propose, 1)
})

test('驳回就不退款', async () => {
  const { graph, pending, payments } = await start(80)
  const result = await decide(graph, 'r1', pending.id, { ...yes, approved: false })
  assert.deepEqual(result, { ok: true, status: 'rejected' })
  assert.deepEqual(payments.all(), [])
})

test('大额要批两次；重复点击第一道审批，不会替财务批准', async () => {
  const { graph, pending, payments } = await start(800)
  await decide(graph, 'r1', pending.id, yes)
  assert.deepEqual(await decide(graph, 'r1', pending.id, yes), { ok: false, reason: 'not_pending' })
  assert.deepEqual(payments.all(), [])

  const finance = await pendingApproval(graph, 'r1')
  assert.equal(finance?.ask.step, 'finance')
  const result = await decide(graph, 'r1', finance!.id, { approved: true, by: '财务' })
  assert.deepEqual(result, { ok: true, status: 'refunded' })
  assert.deepEqual((await graph.getState(thread)).values.approvers, ['审批人', '财务'])
})

test('格式不对的审批会报错，流程仍停在原处，可以重新提交', async () => {
  const { graph, pending, payments } = await start(80)
  const bad = { approved: 'yes', by: 'x' } as unknown as typeof yes
  await assert.rejects(decide(graph, 'r1', pending.id, bad), /expected boolean/)
  assert.deepEqual(payments.all(), [])
  assert.equal((await decide(graph, 'r1', pending.id, yes)).ok, true)
})

test('等待期间订单已在别处退款：批准后不再退', async () => {
  const { graph, pending, payments } = await start(80)
  payments.refund({ orderId: 'o1', amount: 1000, key: '客服后台' })
  assert.deepEqual(await decide(graph, 'r1', pending.id, yes), { ok: true, status: 'order_changed' })
  assert.equal(payments.all().length, 1)
})

test('两个请求同时批准：都通过了检查，靠幂等键只退一次', async () => {
  const { graph, pending, payments, calls } = await start(80)
  await Promise.all([decide(graph, 'r1', pending.id, yes), decide(graph, 'r1', pending.id, yes)])
  assert.equal(calls.refund, 2)
  assert.equal(payments.all().length, 1)
})
