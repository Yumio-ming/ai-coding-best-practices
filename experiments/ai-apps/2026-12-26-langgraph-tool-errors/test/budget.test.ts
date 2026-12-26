import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AIMessage, ToolMessage } from 'langchain'
import { MemorySaver } from '@langchain/langgraph'
import { buildSupport } from '../src/agent.ts'
import { fakeDeps, listOrders, scripted } from './fakes.ts'

const context = { customerId: 'c1', requestId: 'q1' }
const forever = (times: number) => Array.from({ length: times }, () => [listOrders])

test('模型一直调用工具：到上限停下，状态写明原因，同一会话下一轮可用', async () => {
  const model = scripted(...forever(3), '第二轮的回答')
  const { deps, calls } = fakeDeps()
  const { ask } = buildSupport({ model, deps, checkpointer: new MemorySaver(), limits: { maxModelCalls: 3, maxToolCalls: 99 } })
  assert.deepEqual(await ask('t', '查一下', context), { status: 'stopped', reason: 'model_calls' })
  assert.equal(model.callCount, 3)
  assert.equal(calls.listOrders, 3)
  assert.deepEqual(await ask('t', '继续', context), { status: 'answered', text: '第二轮的回答' })
})

test('一次要求 10 个调用：超出工具上限，一个都不执行，每个调用都有结果', async () => {
  const model = scripted(Array.from({ length: 10 }, () => listOrders), '第二轮的回答')
  const { deps, calls } = fakeDeps()
  const { ask } = buildSupport({ model, deps, checkpointer: new MemorySaver(), limits: { maxModelCalls: 8, maxToolCalls: 4 } })
  assert.deepEqual(await ask('t', '查一下', context), { status: 'stopped', reason: 'tool_calls' })
  assert.equal(calls.listOrders, 0)

  assert.equal((await ask('t', '继续', context)).status, 'answered')
  const history = model.calls[1]?.messages ?? []
  const asked = history.filter(AIMessage.isInstance).flatMap((m) => m.tool_calls ?? []).map((c) => c.id)
  const answered = history.filter(ToolMessage.isInstance).map((m) => m.tool_call_id)
  assert.equal(asked.length, 10)
  assert.deepEqual(answered, asked)
})

test('刚好用满上限仍算正常回答；默认的 8 轮不会先撞上 recursionLimit', async () => {
  const { deps } = fakeDeps()
  const build = (model: ReturnType<typeof scripted>) => buildSupport({ model, deps, checkpointer: new MemorySaver() })
  assert.deepEqual(await build(scripted(...forever(7), '答完了')).ask('t', '查', context), { status: 'answered', text: '答完了' })
  assert.deepEqual(await build(scripted(...forever(8))).ask('t', '查', context), { status: 'stopped', reason: 'model_calls' })
})
