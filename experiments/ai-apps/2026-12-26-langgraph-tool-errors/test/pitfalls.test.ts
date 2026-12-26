import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AIMessage, HumanMessage, ToolMessage } from 'langchain'
import { MemorySaver } from '@langchain/langgraph'
import { defaults, keyFromToolCall, officialLimit, withTiming } from '../src/pitfalls.ts'
import { createTicket, fakeDeps, listOrders, scripted } from './fakes.ts'

const input = { messages: [new HumanMessage('帮我看看')] }
const thread = { configurable: { thread_id: 't' } }
const leaky = () => fakeDeps({ listError: () => new Error('connect 10.0.0.8 password=abc') })

test('反例 1：默认把内部地址和密码交给模型，还让它“改正错误”', async () => {
  const model = scripted([listOrders], '好的')
  await defaults(model, leaky().deps).invoke(input)
  assert.match(model.calls[1]?.messages.at(-1)?.text ?? '', /password=abc\n Please fix your mistakes/)
})

test('反例 2：加了计时中间件，工具报错变成整体崩溃，会话里留下没有结果的调用', async () => {
  const model = scripted([listOrders], '第二轮')
  const agent = withTiming(model, leaky().deps, new MemorySaver())
  await assert.rejects(agent.invoke(input, thread), /password=abc/)

  await agent.invoke(input, thread) // 假模型不检查；真实 API 通常会拒绝这样的记录
  const history = model.calls[1]?.messages ?? []
  assert.equal(history.filter(AIMessage.isInstance).flatMap((m) => m.tool_calls ?? []).length, 1)
  assert.equal(history.filter(ToolMessage.isInstance).length, 0)
})

test('反例 3：用 tool_call_id 做幂等键，模型再调一次就有两张工单', async () => {
  const { deps, tickets } = fakeDeps({ lostReplies: 3 })
  await keyFromToolCall(scripted([createTicket('o1')], [createTicket('o1')], '好了'), deps).invoke(input)
  assert.equal(tickets.size, 2)
})

test('反例 4：官方上限触发后，提示混在回答里；下一轮模型没被调用，会话卡死', async () => {
  const model = scripted([listOrders], [listOrders], '第二轮的回答')
  const agent = officialLimit(model, fakeDeps().deps, new MemorySaver())
  for (const _turn of [1, 2]) {
    const last = (await agent.invoke(input, thread)).messages.at(-1)
    assert.ok(AIMessage.isInstance(last))
    assert.match(last.text, /Model call limits exceeded/)
  }
  assert.equal(model.callCount, 2)
})
