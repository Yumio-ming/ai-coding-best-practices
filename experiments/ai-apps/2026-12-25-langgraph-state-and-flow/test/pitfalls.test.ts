import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GraphRecursionError, InvalidUpdateError } from '@langchain/langgraph'
import {
  commandPlusStaticEdge,
  parallelWithoutReducer,
  sequentialWithoutReducer,
  unboundedLoop,
} from '../src/pitfalls.ts'
import { fakeDeps } from './fakes.ts'

test('反例 1：并行写同一字段且没有 reducer，运行时报错', async () => {
  await assert.rejects(parallelWithoutReducer(fakeDeps().deps).invoke({ question: 'q' }), (error) => {
    assert.ok(error instanceof InvalidUpdateError)
    assert.equal(error.lc_error_code, 'INVALID_CONCURRENT_GRAPH_UPDATE')
    return true
  })
})

test('反例 2：改成串行后不报错，但官方文档的结果丢了', async () => {
  const result = await sequentialWithoutReducer(fakeDeps().deps).invoke({ question: 'q' })
  assert.deepEqual(result.findings.map((f) => f.source), ['issues'])
})

test('反例 3：审核没通过，仍然发布了', async () => {
  const log: string[] = []
  await commandPlusStaticEdge(fakeDeps().deps, log).invoke({ draft: 'x' })
  assert.deepEqual(log.sort(), ['askHuman', 'publish'])
})

test('反例 4：循环没有上限，跑满 25 步后抛错，拿不到结果', async () => {
  const { deps, calls } = fakeDeps()
  await assert.rejects(unboundedLoop(deps).invoke({ draft: 'x' }), GraphRecursionError)
  assert.equal(calls.review, 12)
})
