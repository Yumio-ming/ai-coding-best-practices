import assert from 'node:assert/strict'
import { test } from 'node:test'
import { castTicket, parseTicketDirectly } from '../src/naive.ts'
import { CUT_OFF, fakeApi, WRONG_ENUM } from './fake-api.ts'

test('反例 1：as 让不合法的 priority 混进业务数据', async (t) => {
  const { client } = await fakeApi(t, [{ stop_reason: 'schema_enforcement_failed', text: WRONG_ENUM }])
  const ticket = await castTicket(client, 'x')
  assert.equal(ticket.priority as string, 'critical') // 类型上不可能，运行时发生了
})

test('反例 2：parse 抛出的错误不含 stop_reason', async (t) => {
  const { client } = await fakeApi(t, [{ stop_reason: 'max_tokens', text: CUT_OFF }])
  await assert.rejects(parseTicketDirectly(client, 'x'), (error: Error) => {
    assert.match(error.message, /Failed to parse structured output/)
    assert.doesNotMatch(error.message, /max_tokens/)
    assert.equal('stop_reason' in error, false)
    return true
  })
})
