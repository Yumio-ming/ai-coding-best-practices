import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fakePayments } from './fakes.ts'

/** 每一步都在新进程里跑，内存里什么都不剩，只能靠存档。 */
function setup(t: TestContext, kind: 'good' | 'random') {
  const dir = mkdtempSync(join(import.meta.dirname, '.tmp-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const run = (action: string) => {
    const worker = join(import.meta.dirname, 'worker.ts')
    const { status, stdout, stderr } = spawnSync(process.execPath, [worker, dir, kind, action], { encoding: 'utf8' })
    return { code: status, out: stdout.trim(), stderr }
  }
  return { run, refunds: () => fakePayments(80, join(dir, 'payments.json')).all() }
}

test('等审批时重启、退款后崩溃：恢复后仍只退一次，状态正确', (t) => {
  const { run, refunds } = setup(t, 'good')
  assert.equal(run('start').code, 0)
  assert.equal(run('approve-crash').code, 9)
  assert.equal(refunds().length, 1)

  // 订单总额就是 80，已经退完。若先查订单，这里会误报 order_changed。
  const resumed = run('continue')
  assert.equal(resumed.out, 'refunded', resumed.stderr)
  assert.equal(refunds().length, 1)
})

test('反例 3：随机幂等键，崩溃恢复后退了两次', (t) => {
  const { run, refunds } = setup(t, 'random')
  assert.equal(run('start-crash').code, 9)
  const resumed = run('continue')
  assert.equal(resumed.code, 0, resumed.stderr)
  assert.equal(refunds().length, 2)
})
