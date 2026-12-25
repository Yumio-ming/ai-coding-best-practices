import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extractTicket } from '../src/extract.ts'
import { CUT_OFF, fakeApi, GOOD, WRONG_ENUM } from './fake-api.ts'

const ticket = JSON.parse(GOOD)

test('end_turn：返回校验过的数据，只请求一次', async (t) => {
  const { client, sent } = await fakeApi(t, [{ stop_reason: 'end_turn', text: GOOD }])
  assert.deepEqual(await extractTicket(client, 'x'), { status: 'ok', ticket })
  assert.equal(sent.length, 1)
})

test('schema_enforcement_failed：丢弃输出，原样重发一次', async (t) => {
  const { client, sent } = await fakeApi(t, [
    { stop_reason: 'schema_enforcement_failed', text: WRONG_ENUM },
    { stop_reason: 'end_turn', text: GOOD },
  ])
  assert.deepEqual(await extractTicket(client, 'x'), { status: 'ok', ticket })
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[1], sent[0]) // 坏输出没有进入下一次请求
})

test('连续两次 schema_enforcement_failed：转人工，不无限重试', async (t) => {
  const bad = { stop_reason: 'schema_enforcement_failed', text: WRONG_ENUM }
  const { client, sent } = await fakeApi(t, [bad, bad, bad])
  assert.deepEqual(await extractTicket(client, 'x'), { status: 'review', reason: 'schema_enforcement_failed' })
  assert.equal(sent.length, 2)
})

test('max_tokens：额度翻倍后重试', async (t) => {
  const { client, sent } = await fakeApi(t, [
    { stop_reason: 'max_tokens', text: CUT_OFF },
    { stop_reason: 'end_turn', text: GOOD },
  ])
  assert.deepEqual(await extractTicket(client, 'x'), { status: 'ok', ticket })
  assert.deepEqual(sent.map((body) => body.max_tokens), [4096, 8192])
})

test('refusal：带上类别返回，不重试', async (t) => {
  const { client, sent } = await fakeApi(t, [
    { stop_reason: 'refusal', text: '', stop_details: { type: 'refusal', category: 'cyber', explanation: null } },
  ])
  assert.deepEqual(await extractTicket(client, 'x'), { status: 'refused', category: 'cyber' })
  assert.equal(sent.length, 1)
})

test('SDK 还不认识的停止原因：即使 JSON 合法也不使用', async (t) => {
  const { client } = await fakeApi(t, [{ stop_reason: 'something_new', text: GOOD }])
  assert.deepEqual(await extractTicket(client, 'x'), { status: 'review', reason: 'something_new' })
})

test('end_turn 但内容不符合 schema：仍由 Zod 拦下', async (t) => {
  const { client } = await fakeApi(t, [{ stop_reason: 'end_turn', text: WRONG_ENUM }])
  assert.deepEqual(await extractTicket(client, 'x'), { status: 'review', reason: 'invalid_output' })
})
