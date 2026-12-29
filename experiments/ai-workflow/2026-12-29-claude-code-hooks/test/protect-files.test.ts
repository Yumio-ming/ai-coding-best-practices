import assert from 'node:assert/strict'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { isProtected } from '../template/.claude/hooks/shared.mts'
import { makeProject, PITFALLS } from './project.ts'

describe('保护文件', { concurrency: 4 }, () => {
  test('路径规则：反斜杠、大小写和子目录都算，示例文件不算', () => {
    for (const path of ['C:\\p\\.github\\workflows\\ci.yml', '/p/.GitHub/Workflows/ci.yml', '/p/.env', '/p/apps/web/.env.local', '/p/.claude/hooks/shared.mts', '.claude/settings.json'])
      assert.equal(isProtected(path), true, path)
    for (const path of ['/p/.env.example', '/p/src/env.ts', '/p/docs/workflows/a.md', '/p/.claude/settings.local.json'])
      assert.equal(isProtected(path), false, path)
  })

  test('受保护的文件用退出码 2 拦截，普通文件放行', async (t) => {
    const project = makeProject(t)
    const blocked = await project.guard(join(project.dir, '.github', 'workflows', 'ci.yml'))
    assert.equal(blocked.code, 2)
    assert.match(blocked.stderr, /is protected/)
    assert.deepEqual(await project.guard(join(project.dir, 'app.txt')), { code: 0, stdout: '', stderr: '' })
  })

  test('输入缺少路径时报错退出，不会当成没问题', async (t) => {
    const project = makeProject(t)
    const result = await project.hook('protect-files.mts', { hook_event_name: 'PreToolUse', tool_input: {} })
    assert.equal(result.code, 1) // 由 onFailure: "block" 拦住，见 e2e
  })

  test('反例：抛错的退出码是 1，不是拦截', async (t) => {
    const project = makeProject(t)
    const result = await project.hook(join(PITFALLS, 'exit-one.mts'), { tool_input: { file_path: join(project.dir, '.env') } })
    assert.equal(result.code, 1)
  })

  test('反例：只认正斜杠，漏掉 Windows 路径', async (t) => {
    const project = makeProject(t)
    const run = (path: string) => project.hook(join(PITFALLS, 'forward-slash.mts'), { tool_input: { file_path: path } })
    assert.equal((await run('/p/.github/workflows/ci.yml')).code, 2)
    assert.equal((await run('C:\\p\\.github\\workflows\\ci.yml')).code, 0)
  })
})
