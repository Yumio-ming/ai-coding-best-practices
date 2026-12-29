import { execFileSync, spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TestContext } from 'node:test'

const PACKAGE = join(import.meta.dirname, '..')
export const PITFALLS = join(PACKAGE, 'pitfalls')

/** 建一个装好钩子的 git 项目。check 脚本的规则：app.txt 里有 BUG 就失败。 */
export function makeProject(t: TestContext) {
  mkdirSync(join(PACKAGE, '.tmp'), { recursive: true })
  const base = mkdtempSync(join(PACKAGE, '.tmp', 'run '))
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }))
  const dir = join(base, 'project')
  const temp = join(base, 'temp')
  mkdirSync(temp)
  cpSync(join(PACKAGE, 'template'), dir, { recursive: true })

  const write = (path: string, content: string) => {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' })

  write('package.json', JSON.stringify({ scripts: { check: 'node check.mjs' } }))
  write('check.mjs', `import { appendFileSync, readFileSync } from 'node:fs'
appendFileSync('runs.log', 'x')
if (readFileSync('app.txt', 'utf8').includes('BUG')) { console.log('app.txt contains BUG'); process.exit(1) }
`)
  write('.gitignore', '.env\nruns.log\nslow.log\n')
  write('app.txt', 'ok')
  write('.github/workflows/ci.yml', 'original')
  git('init', '-q')
  git('add', '-A')
  git('commit', '-qm', 'init')

  const env = { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp, CLAUDE_PROJECT_DIR: dir }

  /** 像 Claude Code 那样启动钩子：JSON 从 stdin 进，看退出码和输出。 */
  const hook = (script: string, input: object, ...args: string[]) =>
    new Promise<{ code: number | null; stdout: string; stderr: string }>((done, fail) => {
      const path = script.includes('pitfalls') ? script : join(dir, '.claude/hooks', script)
      const child = spawn(process.execPath, [path, ...args], { cwd: dir, env })
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (chunk) => (stdout += chunk))
      child.stderr.on('data', (chunk) => (stderr += chunk))
      child.on('error', fail)
      child.on('close', (code) => done({ code, stdout, stderr }))
      child.stdin.end(JSON.stringify({ session_id: 's1', cwd: dir, ...input }))
    })

  return {
    dir,
    write,
    git,
    hook,
    guard: (path: string) => hook('protect-files.mts', { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path } }),
    prompt: () => hook('check-before-stop.mts', { hook_event_name: 'UserPromptSubmit' }),
    async stop(seconds = '20') {
      const { stdout } = await hook('check-before-stop.mts', { hook_event_name: 'Stop' }, seconds)
      return (stdout ? JSON.parse(stdout) : {}) as { decision?: string; reason?: string; systemMessage?: string }
    },
  }
}
