// UserPromptSubmit：记下开始时的文件内容。Stop：有改动就跑检查，没通过就让 AI 继续。
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { isProtected, readInput } from './shared.mts'

const CHECK = 'node --run check' // 运行 package.json 里的 check 脚本
const MAX_BLOCKS = 3
const TIMEOUT_MS = Number(process.argv[2] ?? 240) * 1000 // 必须小于 settings.json 里的 timeout

type State = { start: string; blocks: number; settled: boolean }

try {
  const input = await readInput()
  const root = git(input.cwd, 'rev-parse', '--show-toplevel')
  const dir = join(tmpdir(), 'claude-check-before-stop')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, input.session_id.replace(/[^\w-]/g, '_') + '.json')
  const saved: State | undefined = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
  const save = (state: State) => writeFileSync(file, JSON.stringify(state))
  const now = snapshot(root, file + '.index')

  if (input.hook_event_name === 'UserPromptSubmit') {
    // 上一轮被打断、没有检查过，就保留原来的起点，免得那些改动逃过检查。
    save({ start: !saved || saved.settled ? now : saved.start, blocks: 0, settled: false })
  } else {
    const state = saved ?? { start: '', blocks: 0, settled: false }
    const problems = now === state.start ? [] : await findProblems(root, state.start, now)
    if (problems.length === 0) {
      save({ ...state, settled: true })
    } else if (state.blocks < MAX_BLOCKS) {
      save({ ...state, blocks: state.blocks + 1 })
      print({ decision: 'block', reason: problems.join('\n\n') })
    } else {
      save({ ...state, settled: true })
      print({ systemMessage: `NOT VERIFIED: still failing after ${MAX_BLOCKS} attempts.\n\n${problems.join('\n\n')}` })
    }
  }
} catch (error) {
  // Stop 不支持 onFailure，钩子坏了会直接放行，所以至少要告诉用户。
  print({ systemMessage: `NOT VERIFIED: the check hook itself failed. ${error}` })
}

async function findProblems(root: string, start: string, now: string) {
  const problems: string[] = []
  if (start) {
    // --no-renames：否则把受保护的文件改名移走时，只会列出新名字。
    const changed = git(root, 'diff', '--name-only', '--no-renames', '-z', start, now).split('\0')
    const touched = changed.filter(isProtected)
    if (touched.length > 0) problems.push(`Protected files changed: ${touched.join(', ')}. Undo your changes to them, and tell the user.`)
  }
  const failure = await runCheck(root)
  if (failure) problems.push(`"${CHECK}" ${failure}\nFix the cause. Do not weaken or skip the check.`)
  return problems
}

/** 工作区全部内容的指纹。用临时索引，不碰用户的暂存区；提交与否不影响结果。 */
function snapshot(root: string, index: string) {
  const current = resolve(root, git(root, 'rev-parse', '--git-path', 'index'))
  if (existsSync(current)) copyFileSync(current, index)
  try {
    const env = { ...process.env, GIT_INDEX_FILE: index }
    execFileSync('git', ['add', '-A'], { cwd: root, env, stdio: ['ignore', 'ignore', 'pipe'] })
    return execFileSync('git', ['write-tree'], { cwd: root, env, encoding: 'utf8' }).trim()
  } finally {
    rmSync(index, { force: true })
  }
}

/** 通过时返回 undefined，否则返回失败原因和最后一段输出。 */
function runCheck(root: string) {
  return new Promise<string | undefined>((done, fail) => {
    const windows = process.platform === 'win32'
    const child = spawn(CHECK, { cwd: root, shell: true, detached: !windows, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    const keep = (chunk: Buffer) => (output = (output + chunk).slice(-4000))
    child.stdout.on('data', keep)
    child.stderr.on('data', keep)
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      // 只杀 shell 不够，真正的测试进程会留在后台，所以连子进程一起结束。
      if (windows) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true })
      else process.kill(-child.pid!, 'SIGKILL')
    }, TIMEOUT_MS)
    child.on('error', fail)
    child.on('close', (code) => {
      clearTimeout(timer)
      if (timedOut) done(`did not finish within ${TIMEOUT_MS / 1000}s:\n${output}`)
      else done(code === 0 ? undefined : `failed:\n${output}`)
    })
  })
}

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function print(output: object) {
  console.log(JSON.stringify(output))
}
