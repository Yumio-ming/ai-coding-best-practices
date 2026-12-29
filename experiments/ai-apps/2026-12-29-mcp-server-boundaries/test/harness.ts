import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TestContext } from 'node:test'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

export const SECRET = 'SECRET-TOKEN'
export const BIG_LINES = 5000

/** 建一个文档目录，旁边放一个不该被读到的目录。 */
export function makeDocs(t: TestContext) {
  const tmp = join(import.meta.dirname, '..', '.tmp')
  mkdirSync(tmp, { recursive: true })
  const base = mkdtempSync(join(tmp, 'run-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))

  const root = join(base, 'docs')
  const secret = join(base, 'docs-private') // 名字以 docs 开头，专门对付 startsWith
  mkdirSync(join(root, 'guide'), { recursive: true })
  mkdirSync(secret)
  writeFileSync(join(secret, 'keys.md'), SECRET)
  writeFileSync(join(root, 'guide', 'setup.md'), '# Setup\nInstall pnpm first.\n')
  writeFileSync(join(root, 'notes.txt'), SECRET)
  writeFileSync(join(root, 'wide.md'), 'x'.repeat(50_000) + '\nlast line')
  writeFileSync(join(root, 'big.md'), Array.from({ length: BIG_LINES }, (_, i) => `row ${i + 1} ${'-'.repeat(80)}`).join('\n'))
  // junction 在 Windows 上不需要管理员权限；其他系统会忽略这个参数，建普通链接。
  symlinkSync(secret, join(root, 'linked'), 'junction')
  return { root, secret }
}

/** 启动真实的服务器进程，用官方客户端连接。 */
export async function connect(t: TestContext, script: string, root: string, mode: 'auto' | 'legacy' = 'auto') {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(import.meta.dirname, '..', script), root],
    stderr: 'pipe',
  })
  let log = ''
  transport.stderr?.on('data', (chunk: Buffer) => (log += chunk.toString()))
  const client = new Client({ name: 'test', version: '1.0.0' }, { versionNegotiation: { mode } })
  await client.connect(transport)
  t.after(() => client.close())

  return {
    client,
    log: () => log,
    async call(name: string, args: Record<string, unknown> = {}, timeout = 10_000) {
      const result = await client.callTool({ name, arguments: args }, { timeout })
      const [first] = result.content
      return { isError: result.isError === true, text: first?.type === 'text' ? first.text : '' }
    },
  }
}
