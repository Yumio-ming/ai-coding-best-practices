import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { BIG_LINES, connect, makeDocs, SECRET } from './harness.ts'

const NAIVE = 'test/naive-main.ts'
const NOISY = 'test/noisy-main.ts'

// 每条测试都用自己的目录和进程，可以同时跑。
describe('反例', { concurrency: 4 }, () => {
  test('反例：startsWith 拦不住同名前缀的目录和链接', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, NAIVE, root)
    assert.equal((await call('read_doc', { path: '../docs-private/keys.md' })).text, SECRET)
    assert.equal((await call('read_doc', { path: 'linked/keys.md' })).text, SECRET)
  })

  test('反例：参数名写错被忽略，返回了整个文件', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, NAIVE, root)
    const result = await call('read_doc', { path: 'big.md', max_lines: 5 })
    assert.equal(result.isError, false)
    assert.equal(result.text.split('\n').length, BIG_LINES)
    assert.ok(result.text.length > 400_000)
  })

  test('反例：异常原文把服务器的绝对路径交给模型', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, NAIVE, root)
    await call('list_docs') // 确认进程已就绪，再删目录
    rmSync(root, { recursive: true })
    const result = await call('list_docs')
    assert.equal(result.isError, true)
    assert.match(result.text, /ENOENT/)
    assert.ok(result.text.includes(root))
  })

  test('反例：往 stdout 写半行，工具已经执行，客户端却等到超时', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, NAIVE, root)
    await call('list_docs') // 确认进程已就绪，超时才能说明问题
    await assert.rejects(call('slow_report', {}, 1000), /timed out/)
    // 连接没有断，也没有别的报错，所以很难联想到是输出的问题。
    assert.equal((await call('list_docs')).isError, false)
  })

  test('同样乱写 stdout，用 serve 启动就能正常回复，输出进了 stderr', async (t) => {
    const { root } = makeDocs(t)
    const { call, log } = await connect(t, NOISY, root)
    assert.equal((await call('slow_report')).text, 'done')
    assert.match(log(), /a dependency prints a banner/)
    assert.match(log(), /building report/)
  })

  for (const [script, clean] of [[NAIVE, false], [NOISY, true]] as const) {
    test(`直接检查 stdout 的每一行：${script} ${clean ? '全是 JSON' : '混进了别的内容'}`, async (t) => {
      const { root } = makeDocs(t)
      const child = spawn(process.execPath, [join(import.meta.dirname, '..', script), root], {
        stdio: ['pipe', 'pipe', 'ignore'],
      })
      t.after(() => child.kill())
      let out = ''
      const answered = new Promise<void>((done) => {
        child.stdout.on('data', (chunk: Buffer) => {
          out += chunk.toString()
          if (out.includes('"id":2') && out.endsWith('\n')) done()
        })
      })
      const send = (message: object) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
      send({
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'raw', version: '1' } },
      })
      send({ method: 'notifications/initialized' })
      send({ id: 2, method: 'tools/call', params: { name: 'slow_report', arguments: {} } })
      await answered

      const isJson = (line: string) => {
        try {
          JSON.parse(line)
          return true
        } catch {
          return false
        }
      }
      assert.equal(out.trimEnd().split('\n').every(isJson), clean)

      // 客户端关闭 stdin 后，进程自己退出。
      child.stdin.end()
      const [code] = await once(child, 'exit')
      assert.equal(code, 0)
    })
  }
})
