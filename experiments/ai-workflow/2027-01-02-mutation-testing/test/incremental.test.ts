import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyProject } from './project.ts'

const spec = `import { test } from 'vitest'
import { refund } from '../src/refund.ts'
import { check } from './check.ts'

test('rejects day 31', () => {
  check(refund({ paidCents: 10_000, refundedCents: 0, daysSinceDelivery: 31, opened: false }, 1_000), { ok: false, reason: 'too-late' })
})
`

test('incremental mode misses a change in a test helper; --force finds it', async () => {
  const project = copyProject('incremental')
  const run = async (...args: string[]) => {
    const { code, output } = await project.stryker('--incremental', '--mutate', 'src/refund.ts', ...args)
    assert.equal(code, 0, output)
    return project.report('reports/mutation.json').files['src/refund.ts']!.mutants.filter((m) => m.status === 'Killed').length
  }
  project.write('specs/refund.spec.ts', spec)
  project.write('specs/check.ts', `import { expect } from 'vitest'\nexport const check = (actual: unknown, expected: unknown) => expect(actual).toEqual(expected)\n`)
  const before = await run()
  assert.ok(before > 0)

  // 辅助函数不再检查任何东西，测试文件本身没变。
  project.write('specs/check.ts', 'export const check = (_actual: unknown, _expected: unknown) => {}\n')
  assert.equal(await run(), before)
  assert.equal(await run('--force'), 0)
})
