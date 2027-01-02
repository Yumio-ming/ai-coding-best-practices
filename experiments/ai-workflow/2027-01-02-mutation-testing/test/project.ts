import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { MutationReport } from '../src/gate.ts'

const root = join(import.meta.dirname, '..')

/** 每个场景都在自己的副本里改代码，不碰原文件，也不会互相影响。 */
export function copyProject(name: string) {
  const dir = join(root, '.tmp', name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  for (const item of [
    'src', 'specs', 'scripts', 'package.json', 'tsconfig.json', 'vitest.config.ts', 'vitest.weak.config.ts',
    'stryker.config.json', 'stryker.weak.config.json',
  ]) cpSync(join(root, item), join(dir, item), { recursive: true })

  const run = (...args: string[]) =>
    new Promise<{ code: number | null; output: string }>((resolve, reject) => {
      const child = spawn(process.execPath, args, { cwd: dir, env: { ...process.env, NO_COLOR: '1' } })
      let output = ''
      child.stdout.on('data', (chunk) => (output += chunk))
      child.stderr.on('data', (chunk) => (output += chunk))
      child.on('error', reject)
      child.on('close', (code) => resolve({ code, output }))
    })
  const bin = (path: string) => join(root, 'node_modules', path)

  return {
    edit(file: string, from: string, to: string) {
      const text = readFileSync(join(dir, file), 'utf8')
      if (!text.includes(from)) throw new Error(`${file} does not contain: ${from}`)
      writeFileSync(join(dir, file), text.replace(from, () => to))
    },
    write: (file: string, text: string) => writeFileSync(join(dir, file), text),
    vitest: (...args: string[]) => run(bin('vitest/vitest.mjs'), 'run', ...args),
    stryker: (...args: string[]) => run(bin('@stryker-mutator/core/bin/stryker.js'), 'run', ...args),
    gate: (report: string) => run('scripts/gate.ts', report),
    report: (file: string) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as MutationReport,
  }
}
