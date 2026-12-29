import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { BIG_LINES, connect, makeDocs, SECRET } from './harness.ts'

const MAIN = 'src/main.ts'

// 每条测试都用自己的目录和进程，可以同时跑。
describe('文档服务器', { concurrency: 4 }, () => {
  for (const mode of ['auto', 'legacy'] as const) {
    test(`先搜索再读取（${mode === 'auto' ? '2026-07-28 协议' : '旧协议'}）`, async (t) => {
      const { root } = makeDocs(t)
      const { client, call } = await connect(t, MAIN, root, mode)
      assert.equal(client.getProtocolEra(), mode === 'auto' ? 'modern' : 'legacy')

      assert.equal((await call('search_docs', { query: 'PNPM' })).text, 'guide/setup.md:2: Install pnpm first.')
      const doc = await call('read_doc', { path: 'guide/setup.md' })
      assert.match(doc.text, /^# Setup\nInstall pnpm first\./)
      assert.match(doc.text, /End of doc/)
    })
  }

  test('越界的路径都读不到，而且回复和“不存在”一样', async (t) => {
    const { root, secret } = makeDocs(t)
    const { call } = await connect(t, MAIN, root)
    const paths = [
      '../docs-private/keys.md',
      'guide/../../docs-private/keys.md',
      join(secret, 'keys.md'),
      'linked/keys.md',
      'notes.txt',
      'guide',
      '.',
      'bad\0name.md',
      'missing.md',
    ]
    for (const path of paths) {
      const result = await call('read_doc', { path })
      assert.deepEqual(result, {
        isError: true,
        text: `No readable doc at "${path}". Use search_docs to find valid paths.`,
      })
    }
  })

  test('搜索也不会跟着链接跑到外面', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, MAIN, root)
    assert.match((await call('search_docs', { query: SECRET })).text, /^No matches/)
  })

  test('长文档分页返回，按提示能完整读完', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, MAIN, root)
    const rows: string[] = []
    let startLine = 1
    for (;;) {
      const { text } = await call('read_doc', { path: 'big.md', startLine, maxLines: 500 })
      assert.ok(text.length < 20_200, `一次返回了 ${text.length} 个字符`)
      rows.push(...text.split('\n').filter((line) => line.startsWith('row ')))
      const next = /startLine=(\d+)/.exec(text)?.[1]
      if (!next) break
      startLine = Number(next)
    }
    assert.equal(rows.length, BIG_LINES)
    assert.equal(new Set(rows).size, BIG_LINES)
  })

  test('一行就超过上限时截断，并且能继续往下读', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, MAIN, root)
    const first = await call('read_doc', { path: 'wide.md' })
    assert.ok(first.text.length < 20_200)
    assert.match(first.text, /\[line cut\]/)
    assert.match(first.text, /startLine=2/)
    assert.match((await call('read_doc', { path: 'wide.md', startLine: 2 })).text, /^last line/)
  })

  test('搜索结果有上限，并说明还有更多', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, MAIN, root)
    const { text } = await call('search_docs', { query: 'row', limit: 5 })
    assert.equal(text.split('\n').filter((line) => line.startsWith('big.md:')).length, 5)
    assert.match(text, /More matches exist/)
  })

  test('参数名写错会报错，模型能看到错在哪', async (t) => {
    const { root } = makeDocs(t)
    const { call } = await connect(t, MAIN, root)
    const result = await call('read_doc', { path: 'big.md', max_lines: 5 })
    assert.equal(result.isError, true)
    assert.match(result.text, /max_lines/)
  })

  test('意外错误只给模型编号，细节留在 stderr', async (t) => {
    const { root } = makeDocs(t)
    const { call, log } = await connect(t, MAIN, root)
    await call('search_docs', { query: 'pnpm' }) // 确认进程已就绪，再删目录
    rmSync(root, { recursive: true })
    const result = await call('search_docs', { query: 'pnpm' })
    assert.equal(result.isError, true)
    assert.doesNotMatch(result.text, /ENOENT|docs/)
    const ref = /ref (\w+)/.exec(result.text)?.[1]
    assert.ok(ref)
    assert.match(log(), new RegExp(`\\[${ref}\\] search_docs failed:[^]*ENOENT`))
  })

  test('两个工具都标为只读', async (t) => {
    const { root } = makeDocs(t)
    const { client } = await connect(t, MAIN, root)
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map((tool) => [tool.name, tool.annotations?.readOnlyHint]), [
      ['search_docs', true],
      ['read_doc', true],
    ])
  })
})
