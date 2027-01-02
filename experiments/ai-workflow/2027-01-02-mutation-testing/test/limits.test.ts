import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyProject } from './project.ts'

test('one comment turns the score into NaN, which passes a 100% threshold; the gate rejects it', async () => {
  const project = copyProject('disabled')
  project.edit('src/refund.ts', 'export type Order', '// Stryker disable all\nexport type Order')
  project.edit('stryker.weak.config.json', '"concurrency"', '"thresholds": { "high": 100, "low": 100, "break": 100 },\n  "concurrency"')

  const stryker = await project.stryker('stryker.weak.config.json')
  assert.equal(stryker.code, 0, stryker.output)
  assert.match(stryker.output, /score of NaN is greater than or equal to break threshold 100/)
  const gate = await project.gate('reports/weak.json')
  assert.equal(gate.code, 1)
  assert.match(gate.output, /No change was tested/)
  assert.match(gate.output, /ignored without a reason/)
})

test('expected values copied from buggy code: full score, wrong behaviour', async () => {
  const project = copyProject('copied')
  project.edit('src/refund.ts', 'daysSinceDelivery > 30', 'daysSinceDelivery >= 30')
  const fromRules = await project.vitest('specs/refund.spec.ts')
  assert.equal(fromRules.code, 1)
  assert.match(fromRules.output, /accepts day 30/)

  // 照着代码的输出改期望值，让测试变绿。
  project.edit(
    'specs/refund.spec.ts',
    "daysSinceDelivery: 30 }, 1_000)).toEqual({ ok: true, cents: 1_000 })",
    "daysSinceDelivery: 30 }, 1_000)).toEqual({ ok: false, reason: 'too-late' })",
  )
  project.edit(
    'specs/refund.spec.ts',
    "daysSinceDelivery: 31 }, 1_000)).toEqual({ ok: false, reason: 'too-late' })",
    "daysSinceDelivery: 29 }, 1_000)).toEqual({ ok: true, cents: 1_000 })",
  )
  const stryker = await project.stryker('--mutate', 'src/refund.ts')
  assert.equal(stryker.code, 0, stryker.output)
  const gate = await project.gate('reports/mutation.json')
  assert.equal(gate.code, 0, gate.output)
  assert.match(gate.output, /Tests caught 21 of 21 changes/)
})
