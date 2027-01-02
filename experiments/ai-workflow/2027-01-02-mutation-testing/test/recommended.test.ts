import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyProject } from './project.ts'

test('recommended tests: every change is caught, in the gate script too', async () => {
  const project = copyProject('recommended')
  const stryker = await project.stryker()
  assert.equal(stryker.code, 0, stryker.output)
  const gate = await project.gate('reports/mutation.json')
  assert.equal(gate.code, 0, gate.output)
  assert.deepEqual(Object.keys(project.report('reports/mutation.json').files).sort(), ['src/gate.ts', 'src/refund.ts'])
})
