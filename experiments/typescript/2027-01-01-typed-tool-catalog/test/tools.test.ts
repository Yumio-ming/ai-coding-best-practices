// 编译器管不到的部分：模型的输入、数据库里的多余字段、旧记录。
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod'
import * as z from 'zod/v4'
import { toolNames } from '../src/catalog.ts'
import { readEvent, type ToolEvent } from '../src/events.ts'
import { handlers, type Context, type Handlers } from '../src/handlers.ts'
import * as naive from '../src/naive.ts'
import { createTools, inputSchema } from '../src/tools.ts'
import { render } from '../src/view.ts'

const SECRET = 'suspected fraud'
const ctx: Context = {
  customerId: 'c1',
  orders: [
    { orderId: 'ord_1', customerId: 'c1', status: 'paid', totalCents: 1250, internalNote: SECRET },
    { orderId: 'ord_2', customerId: 'c2', status: 'paid', totalCents: 9900, internalNote: SECRET },
  ],
}

/** 假的 Messages API：第一轮按脚本调用一个工具，第二轮结束。返回模型收到的工具结果和界面记录。 */
async function callOnce(t: TestContext, name: string, input: unknown, impl: Handlers = handlers) {
  const requests: Anthropic.Beta.Messages.MessageCreateParams[] = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push(JSON.parse(body))
    const first = requests.length === 1
    res.setHeader('content-type', 'application/json').end(
      JSON.stringify({
        id: `msg_${requests.length}`,
        type: 'message',
        role: 'assistant',
        model: 'fake',
        content: first ? [{ type: 'tool_use', id: 'toolu_1', name, input }] : [{ type: 'text', text: 'done' }],
        stop_reason: first ? 'tool_use' : 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const client = new Anthropic({
    apiKey: 'test',
    baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    maxRetries: 0,
  })
  const events: ToolEvent[] = []
  await client.beta.messages.toolRunner({
    model: 'claude-opus-5-6',
    max_tokens: 1000,
    max_iterations: 3,
    messages: [{ role: 'user', content: 'hi' }],
    tools: createTools(impl, ctx, (event) => events.push(event)),
  })
  assert.equal(requests.length, 2)
  const content = requests[1]!.messages.at(-1)!.content
  assert.ok(Array.isArray(content))
  const result = content[0]
  assert.ok(result?.type === 'tool_result')
  return { requests, result, events }
}

test('正常调用：默认值补上，结果发给模型，界面能显示', async (t) => {
  const { requests, result, events } = await callOnce(t, 'list_orders', {})
  assert.deepEqual(requests[0]!.tools?.map((tool) => 'name' in tool && tool.name), toolNames)
  assert.ok(requests[0]!.tools?.every((tool) => 'strict' in tool && tool.strict))
  assert.equal(result.is_error, undefined)
  assert.equal(render(events[0]!), '1 orders (asked for up to 5)')
})

test('数据库的多余字段不会发给模型，也不进界面记录', async (t) => {
  const { result, events } = await callOnce(t, 'get_order', { orderId: 'ord_1' })
  assert.deepEqual(JSON.parse(String(result.content)), { orderId: 'ord_1', status: 'paid', totalCents: 1250 })
  assert.ok(!JSON.stringify(events).includes(SECRET))
  assert.equal(render(events[0]!), 'Order ord_1: paid, $12.50')
})

test('反例：同样的整行返回，内部备注发给了模型', () => {
  assert.ok(naive.runTool('get_order', { orderId: 'ord_1' }).includes(SECRET))
})

test('输入不合格：不执行，模型看到原因，界面记为失败', async (t) => {
  const list = t.mock.fn(handlers.list_orders)
  const { result, events } = await callOnce(t, 'list_orders', { limit: 500 }, { ...handlers, list_orders: list })
  assert.equal(list.mock.callCount(), 0)
  assert.equal(result.is_error, true)
  assert.match(JSON.stringify(result.content), /limit/)
  assert.deepEqual(events, [{ state: 'failed', name: 'list_orders' }])
})

test('反例：输入类型不对，直接在实现里崩溃', () => {
  assert.throws(() => naive.runTool('get_order', { orderId: 1 }), TypeError)
})

test('别人的订单：查不到', async (t) => {
  const { result } = await callOnce(t, 'get_order', { orderId: 'ord_2' })
  assert.equal(result.is_error, true)
  assert.match(JSON.stringify(result.content), /No such order/)
})

test('实现返回的数据不合格：不发给模型，细节只进日志', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const broken: Handlers = {
    ...handlers,
    // 数据库里的值和类型声明不一致，编译器看不出来。
    get_order: async () => ({ orderId: 'ord_1', status: 'paid', totalCents: JSON.parse('"12.50"') }),
  }
  const { result, events } = await callOnce(t, 'get_order', { orderId: 'ord_1' }, broken)
  assert.equal(result.is_error, true)
  assert.ok(!JSON.stringify(result.content).includes('totalCents'))
  assert.equal(events[0]!.state, 'failed')
  assert.equal(log.mock.callCount(), 1)
})

test('存下的记录读回来仍能显示', async (t) => {
  const { events } = await callOnce(t, 'get_order', { orderId: 'ord_1' })
  assert.deepEqual(readEvent(JSON.parse(JSON.stringify(events[0]))), events[0])
})

test('旧格式、已删除的工具、特殊名字：都不会让页面崩溃', () => {
  const input = { orderId: 'ord_1' }
  const old = { state: 'done', name: 'get_order', input, output: { orderId: 'ord_1', status: 'paid', total: 12.5 } }
  const output = { orderId: 'ord_1', status: 'paid', totalCents: 1250 }
  const oldInput = { ...old, input: { id: 1 }, output }
  for (const stored of [old, oldInput, { ...old, name: 'removed_tool' }, { ...old, name: 'constructor' }, null, 'text']) {
    const event = readEvent(stored)
    assert.equal(event.state, 'unreadable')
    assert.match(render(event), /can no longer be shown/)
  }
  assert.equal(render(readEvent({ state: 'failed', name: 'removed_tool' })), 'removed_tool failed')
})

const RANGES = /"(minimum|maximum|exclusiveMinimum|exclusiveMaximum|multipleOf)"/

test('发给模型的 schema：没有数值范围，有默认值的字段可以不填', () => {
  for (const name of toolNames) {
    const schema = inputSchema(name)
    assert.doesNotMatch(JSON.stringify(schema), RANGES)
    assert.equal(schema.additionalProperties, false)
  }
  assert.equal(inputSchema('list_orders').required, undefined)
  assert.deepEqual(inputSchema('get_order').required, ['orderId'])
})

test('反例：betaZodTool 直接转换，整数带上范围，默认值字段变成必填', () => {
  const tool = betaZodTool({
    name: 'list_orders',
    description: 'List orders.',
    strict: true,
    inputSchema: z.strictObject({ limit: z.int().default(5) }),
    run: () => '',
  })
  assert.ok('input_schema' in tool)
  assert.match(JSON.stringify(tool.input_schema), RANGES)
  assert.deepEqual(tool.input_schema.required, ['limit'])
})
