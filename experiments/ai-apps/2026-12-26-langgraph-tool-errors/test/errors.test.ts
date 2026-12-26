import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MemorySaver } from '@langchain/langgraph'
import { buildSupport } from '../src/agent.ts'
import { TransientError } from '../src/deps.ts'
import { createTicket, fakeDeps, listOrders, scripted } from './fakes.ts'

const context = { customerId: 'c1', requestId: 'q1' }

function setup(model: ReturnType<typeof scripted>, fake = fakeDeps()) {
  const support = buildSupport({ model, deps: fake.deps, checkpointer: new MemorySaver(), retryDelayMs: 1 })
  /** 模型第 n 次被调用时，看到的最后一条消息。 */
  const seen = (n: number) => model.calls[n - 1]?.messages.at(-1)?.text ?? ''
  return { ...support, ...fake, model, seen }
}

test('暂时性故障：自动重试后成功，模型不知情', async () => {
  const fake = fakeDeps({ listError: (n) => (n <= 2 ? new TransientError('503') : undefined) })
  const { ask, calls, seen, reported } = setup(scripted([listOrders], '你有一个订单'), fake)
  assert.deepEqual(await ask('t', '我的订单', context), { status: 'answered', text: '你有一个订单' })
  assert.equal(calls.listOrders, 3)
  assert.match(seen(2), /手机/)
  assert.deepEqual(reported, [])
})

test('重试用完：最多执行 3 次，告诉模型结果未知，并上报', async () => {
  const fake = fakeDeps({ listError: () => new TransientError('503 from 10.0.0.8') })
  const { ask, calls, seen, reported } = setup(scripted([listOrders], '请稍后再试'), fake)
  assert.equal((await ask('t', '我的订单', context)).status, 'answered')
  assert.equal(calls.listOrders, 3)
  assert.match(seen(2), /暂时不可用/)
  assert.doesNotMatch(seen(2), /10\.0\.0\.8/)
  assert.equal(reported.length, 1)
})

test('订单号错了：不重试，模型按提示改正', async () => {
  const model = scripted([createTicket('o9')], [listOrders], [createTicket('o1')], '已建工单 T1')
  const { ask, calls, seen, tickets } = setup(model)
  await ask('t', '屏幕碎了', context)
  assert.match(seen(2), /没有订单 o9.*list_orders/)
  assert.equal(calls.listOrders, 3) // 三次工具调用各查一次，没有多余的重试
  assert.equal(tickets.size, 1)
})

test('参数格式不对：给出校验结果，不带调用栈和路径', async () => {
  const { ask, seen, reported } = setup(scripted([createTicket(5)], '请提供订单号'))
  await ask('t', '屏幕碎了', context)
  assert.match(seen(2), /expected string, received number/)
  assert.doesNotMatch(seen(2), /node_modules|\.js:/)
  assert.deepEqual(reported, [])
})

test('意外错误：不重试，细节只进日志，会话能继续', async () => {
  const bug = new Error('connect 10.0.0.8 password=abc')
  const fake = fakeDeps({ listError: (n) => (n === 1 ? bug : undefined) })
  const { ask, calls, seen, reported } = setup(scripted([listOrders], '需要人工处理', '还在'), fake)
  await ask('t', '我的订单', context)
  assert.equal(calls.listOrders, 1)
  assert.doesNotMatch(seen(2), /password|10\.0\.0\.8/)
  assert.deepEqual(reported, [bug])
  assert.deepEqual(await ask('t', '在吗', { ...context, requestId: 'q2' }), { status: 'answered', text: '还在' })
})

test('建单成功但响应丢失：自动重试加上模型再次调用，仍只有一张工单', async () => {
  const model = scripted([createTicket('o1')], [createTicket('o1', '手机屏幕碎裂')], '已建工单 T1')
  const { ask, calls, tickets, seen } = setup(model, fakeDeps({ lostReplies: 3 }))
  await ask('t', '屏幕碎了', context)
  assert.equal(calls.createTicket, 4)
  assert.equal(tickets.size, 1)
  assert.match(seen(2), /结果未知/)
  assert.match(seen(3), /已建工单 T1/)
})
