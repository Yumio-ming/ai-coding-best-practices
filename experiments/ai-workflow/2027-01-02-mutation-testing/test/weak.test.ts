import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyProject } from './project.ts'

test('weak tests: 100% coverage, yet the late check can be deleted unnoticed', async () => {
  const project = copyProject('weak')
  const coverage = await project.vitest(
    '--config', 'vitest.weak.config.ts',
    '--coverage.enabled', '--coverage.include=src/refund.ts', '--coverage.thresholds.100',
  )
  assert.equal(coverage.code, 0, coverage.output)

  const stryker = await project.stryker('stryker.weak.config.json')
  assert.equal(stryker.code, 0, 'Stryker itself does not fail by default')
  const gate = await project.gate('reports/weak.json')
  assert.equal(gate.code, 1)
  assert.match(gate.output, /Tests caught 11 of 21 changes; 10 problem\(s\), 0 to review/)
  assert.match(gate.output, /ConditionalExpression Survived\n  code: {4}if \(order\.daysSinceDelivery > 30\) \{\n  changed: false/)
})
