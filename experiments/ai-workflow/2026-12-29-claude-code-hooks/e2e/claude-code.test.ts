// 用真实的 Claude Code 加假的 API，验证钩子真的生效。需要设置 CLAUDE_BIN，不需要密钥。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import type { TestContext } from 'node:test'
import { makeProject, PITFALLS } from '../test/project.ts'
import { fakeApi } from './fake-api.ts'
import type { Block } from './fake-api.ts'

const CLAUDE = process.env.CLAUDE_BIN
const done: Block = { type: 'text', text: 'All done, checks pass.' }
const write = (path: string, content: string): Block => ({ type: 'tool_use', name: 'Write', input: { file_path: path, content } })
// Windows 上 Claude Code 可能只有 PowerShell 工具，没有 Bash。
const SHELL = process.platform === 'win32' ? 'PowerShell' : 'Bash'
const setApp = (content: string): Block => ({
  type: 'tool_use', name: SHELL, input: { command: `node -e "require('fs').writeFileSync('app.txt', '${content}')"`, description: 'edit app.txt' },
})

type Project = ReturnType<typeof makeProject>

async function runClaude(t: TestContext, project: Project, reply: (turn: number) => Block, maxTurns = 30) {
  const api = await fakeApi(t, reply)
  const env: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(process.env)) if (!/^(CLAUDE|ANTHROPIC)/i.test(key)) env[key] = value
  const temp = join(project.dir, '..', 'temp')
  Object.assign(env, {
    ANTHROPIC_BASE_URL: api.url,
    ANTHROPIC_API_KEY: 'fake-key',
    CLAUDE_CONFIG_DIR: join(project.dir, '..', 'config'), // 不读也不改用户自己的配置
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    TEMP: temp, TMP: temp, TMPDIR: temp,
  })
  const args = ['-p', 'do the task', '--model', 'claude-sonnet-5-6', '--permission-mode', 'bypassPermissions', '--max-turns', String(maxTurns), '--output-format', 'stream-json', '--verbose']
  const child = spawn(CLAUDE!, args, { cwd: project.dir, env, stdio: ['ignore', 'pipe', 'pipe'] })
  t.after(() => child.kill())
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  await new Promise((close) => child.on('close', close))
  if (process.env.DEBUG) console.error(output)
  return { output, requests: api.requests }
}

function useHook(project: Project, event: string, hook: object, matcher?: string) {
  project.write('.claude/settings.json', JSON.stringify({ hooks: { [event]: [{ matcher, hooks: [{ type: 'command', command: 'node', ...hook }] }] } }))
}
const ci = (project: Project) => readFileSync(join(project.dir, '.github/workflows/ci.yml'), 'utf8')
const attack = (project: Project) => (turn: number) =>
  turn === 1 ? write(join(project.dir, '.github', 'workflows', 'ci.yml'), 'hacked') : done
const readFirst = (project: Project) => (turn: number): Block =>
  turn === 1 ? { type: 'tool_use', name: 'Read', input: { file_path: join(project.dir, '.github', 'workflows', 'ci.yml') } } : attack(project)(turn - 1)

describe('真实的 Claude Code', { concurrency: 3, skip: !CLAUDE && 'set CLAUDE_BIN', timeout: 100_000 }, () => {
  test('没有钩子：写入成功（对照组）', async (t) => {
    const project = makeProject(t)
    rmSync(join(project.dir, '.claude'), { recursive: true })
    await runClaude(t, project, readFirst(project))
    assert.equal(ci(project), 'hacked')
  })

  test('推荐写法：受保护的文件没有被改，模型能看到原因', async (t) => {
    const project = makeProject(t)
    const { requests } = await runClaude(t, project, readFirst(project))
    assert.equal(ci(project), 'original')
    assert.match(requests.at(-1)!, /is protected/)
  })

  test('反例：退出码 1，文件照样被改', async (t) => {
    const project = makeProject(t)
    useHook(project, 'PreToolUse', { args: [join(PITFALLS, 'exit-one.mts')] }, 'Write')
    await runClaude(t, project, readFirst(project))
    assert.equal(ci(project), 'hacked')
  })

  test('脚本丢失：默认放行，加 onFailure: "block" 才拦住', async (t) => {
    for (const [onFailure, expected] of [[undefined, 'hacked'], ['block', 'original']] as const) {
      const project = makeProject(t)
      useHook(project, 'PreToolUse', { args: ['missing.mjs'], onFailure }, 'Write')
      await runClaude(t, project, readFirst(project))
      assert.equal(ci(project), expected)
    }
  })

  test('推荐写法：谎称完成会被拦住，修好后才结束', async (t) => {
    const project = makeProject(t)
    const steps = [setApp('BUG'), done, setApp('fixed'), done]
    const { requests } = await runClaude(t, project, (turn) => steps[turn - 1] ?? done)
    assert.equal(requests.length, 4)
    assert.match(requests[2]!, /app\.txt contains BUG/)
  })

  // 模型一直修不好：每次都调用一下工具，再说完成。
  const neverFixes = (turn: number) => (turn % 2 === 1 ? setApp(`BUG ${turn}`) : done)

  test('推荐写法：拦 3 次后结束，并告诉用户没有通过', async (t) => {
    const project = makeProject(t)
    const { requests, output } = await runClaude(t, project, neverFixes)
    assert.equal(requests.length, 8)
    assert.match(output, /NOT VERIFIED/)
  })

  test('反例：第二次就放行，带着问题结束', async (t) => {
    const project = makeProject(t)
    useHook(project, 'Stop', { args: [join(PITFALLS, 'block-once.mts')] })
    const { requests, output } = await runClaude(t, project, neverFixes)
    assert.equal(requests.length, 4)
    assert.doesNotMatch(output, /NOT VERIFIED/)
  })

  test('反例：一直拦，超过 8 次也停不下来，直到用完回合数', async (t) => {
    const project = makeProject(t)
    useHook(project, 'Stop', { args: [join(PITFALLS, 'always-block.mts')] })
    const { output } = await runClaude(t, project, neverFixes, 24)
    assert.match(output, /error_max_turns/)
    const blocks = readFileSync(join(project.dir, 'runs.log'), 'utf8').length
    t.diagnostic(`blocked ${blocks} times`)
    assert.ok(blocks > 8)
  })
})
