import assert from 'node:assert/strict'
import { test } from 'node:test'
import { afterReview, buildGraph } from '../src/graph.ts'
import { answer } from '../src/plain.ts'
import { fakeDeps } from './fakes.ts'

const viaGraph = (deps: Parameters<typeof buildGraph>[0]) => buildGraph(deps).invoke({ question: 'q' })
const viaPlain = (deps: Parameters<typeof answer>[0]) => answer(deps, 'q')

for (const [name, run] of [['图', viaGraph], ['普通函数', viaPlain]] as const) {
  test(`${name}：两路检索结果都保留，且只写一次`, async () => {
    const { deps, calls } = fakeDeps(1)
    const result = await run(deps)
    assert.deepEqual(result.findings.map((f) => f.source).sort(), ['docs', 'issues'])
    assert.equal(calls.write, 1)
    assert.equal(result.status, 'published')
  })

  test(`${name}：没通过时带着意见重写，检索结果不重复累加`, async () => {
    const { deps, calls } = fakeDeps(2)
    const result = await run(deps)
    assert.equal(result.draft, '第 2 稿')
    assert.deepEqual(calls.feedback, ['', '意见 1'])
    assert.deepEqual(calls.findings, [2, 2])
  })

  test(`${name}：始终不通过时，3 稿后转人工并保留最后一稿`, async () => {
    const { deps, calls } = fakeDeps()
    const result = await run(deps)
    assert.equal(result.status, 'needs_human')
    assert.equal(result.draft, '第 3 稿')
    assert.equal(calls.write, 3)
  })
}

test('路由函数可以脱离图测试', () => {
  assert.equal(afterReview({ approved: true, drafts: 3 }), 'publish')
  assert.equal(afterReview({ approved: false, drafts: 2 }), 'write')
  assert.equal(afterReview({ approved: false, drafts: 3 }), 'askHuman')
})
