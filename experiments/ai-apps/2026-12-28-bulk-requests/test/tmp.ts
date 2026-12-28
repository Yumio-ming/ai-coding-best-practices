import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { TestContext } from 'node:test'

// 临时文件放在包内的 .tmp，用完即删。
export function tmpFile(t: TestContext) {
  const root = join(import.meta.dirname, '..', '.tmp')
  mkdirSync(root, { recursive: true })
  const dir = mkdtempSync(join(root, 'run-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'results.jsonl')
}
