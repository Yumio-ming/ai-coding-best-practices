import assert from 'node:assert/strict'
import { existsSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { makeProject, PITFALLS } from './project.ts'

const ran = (dir: string) => existsSync(join(dir, 'runs.log'))

describe('结束前检查', { concurrency: 4 }, () => {
  test('没有改动就不跑检查，原来就有的问题也不算在 AI 头上', async (t) => {
    const project = makeProject(t)
    project.write('app.txt', 'BUG')
    await project.prompt()
    assert.deepEqual(await project.stop(), {})
    assert.equal(ran(project.dir), false)
  })

  test('检查没通过就拦住并给出输出，修好后放行', async (t) => {
    const project = makeProject(t)
    await project.prompt()
    project.write('app.txt', 'BUG')
    const blocked = await project.stop()
    assert.equal(blocked.decision, 'block')
    assert.match(blocked.reason!, /app\.txt contains BUG/)
    project.write('app.txt', 'fixed')
    assert.deepEqual(await project.stop(), {})
  })

  test('改完就提交，也要检查', async (t) => {
    const project = makeProject(t)
    await project.prompt()
    project.write('app.txt', 'BUG')
    project.git('commit', '-qam', 'done')
    assert.equal((await project.stop()).decision, 'block')
  })

  test('最多拦 3 次，然后放行并告诉用户没有通过', async (t) => {
    const project = makeProject(t)
    await project.prompt()
    project.write('app.txt', 'BUG')
    for (let i = 0; i < 3; i++) assert.equal((await project.stop()).decision, 'block')
    const last = await project.stop()
    assert.equal(last.decision, undefined)
    assert.match(last.systemMessage!, /NOT VERIFIED.*3 attempts/)
  })

  test('上一轮被打断时，那些改动留到下一轮检查', async (t) => {
    const project = makeProject(t)
    await project.prompt()
    project.write('app.txt', 'BUG')
    await project.prompt() // 没有经过 Stop
    assert.equal((await project.stop()).decision, 'block')
  })

  test('用命令改了受保护的文件，结束时也能发现；改名移走也算', async (t) => {
    for (const change of ['edit', 'rename']) {
      const project = makeProject(t)
      await project.prompt()
      const file = join(project.dir, '.github/workflows/ci.yml')
      if (change === 'edit') project.write('.github/workflows/ci.yml', 'changed')
      else renameSync(file, join(project.dir, 'moved.yml'))
      assert.match((await project.stop()).reason!, /Protected files changed: \.github\/workflows\/ci\.yml/)
    }
  })

  test('不动用户的暂存区', async (t) => {
    const project = makeProject(t)
    project.write('app.txt', 'staged')
    project.git('add', 'app.txt')
    project.write('new.txt', 'untracked')
    const before = project.git('status', '--porcelain')
    await project.prompt()
    await project.stop()
    assert.equal(project.git('status', '--porcelain'), before)
  })

  test('检查超时：拦住，并且不留下后台进程', async (t) => {
    const project = makeProject(t)
    await project.prompt()
    project.write('check.mjs', `import { appendFileSync } from 'node:fs'
setInterval(() => appendFileSync('slow.log', 'x'), 50)
setTimeout(() => process.exit(), 15_000)`)
    const started = Date.now()
    assert.match((await project.stop('3')).reason!, /did not finish within 3s/)
    assert.ok(Date.now() - started < 10_000) // 只结束 shell 的话，会一直等到 15 秒后脚本自己退出
    const log = join(project.dir, 'slow.log')
    const size = readFileSync(log, 'utf8').length
    assert.ok(size > 0) // 确实启动过
    await sleep(500)
    assert.equal(readFileSync(log, 'utf8').length, size)
  })

  test('钩子自己出错时，告诉用户没有检查', async (t) => {
    const project = makeProject(t)
    const outside = { hook_event_name: 'Stop', cwd: join(project.dir, 'missing') }
    const { code, stdout } = await project.hook('check-before-stop.mts', outside)
    assert.equal(code, 0)
    assert.match(JSON.parse(stdout).systemMessage, /NOT VERIFIED: the check hook itself failed/)
  })

  test('反例：第二次就放行，问题还在', async (t) => {
    const project = makeProject(t)
    project.write('app.txt', 'BUG')
    const script = join(PITFALLS, 'block-once.mts')
    assert.equal((await project.hook(script, { stop_hook_active: false })).code, 2)
    assert.equal((await project.hook(script, { stop_hook_active: true })).code, 0)
  })
})
