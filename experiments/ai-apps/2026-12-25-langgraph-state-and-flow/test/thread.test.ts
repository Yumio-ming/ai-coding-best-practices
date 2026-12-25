import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MemorySaver } from '@langchain/langgraph'
import { buildGraph } from '../src/graph.ts'
import { fakeDeps } from './fakes.ts'

test('注意：同一 thread 再次提问，会带着上一轮的结果和次数', async () => {
  const { deps, calls } = fakeDeps()
  const graph = buildGraph(deps, new MemorySaver())
  const thread = { configurable: { thread_id: 'same' } }

  await graph.invoke({ question: '问题一' }, thread)
  const second = await graph.invoke({ question: '问题二' }, thread)

  assert.equal(second.findings.length, 4) // 混进了问题一的 2 条
  assert.equal(second.drafts, 4) // 从 3 接着数，只写一稿就转人工
  assert.equal(calls.write, 4)
})

test('换一个 thread，状态从头开始', async () => {
  const { deps } = fakeDeps(1)
  const graph = buildGraph(deps, new MemorySaver())
  await graph.invoke({ question: '问题一' }, { configurable: { thread_id: 'a' } })
  const second = await graph.invoke({ question: '问题二' }, { configurable: { thread_id: 'b' } })
  assert.equal(second.findings.length, 2)
  assert.equal(second.drafts, 1)
})
