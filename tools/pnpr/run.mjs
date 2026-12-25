// 运行固定版本的 pnpr。密钥首次运行时生成，只存在被 git 忽略的 .pnpr/ 里。
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const secretFile = `${root}.pnpr/secret`
if (!existsSync(secretFile)) {
  mkdirSync(`${root}.pnpr`, { recursive: true })
  writeFileSync(secretFile, randomBytes(32).toString('hex'), { mode: 0o600 })
}

const args = process.argv.slice(2)
if (args.some((a) => !/^[\w.@:/=-]+$/.test(a))) throw new Error('参数只能包含字母、数字和 . _ @ : / = -')
const { status } = spawnSync(
  ['pnpm dlx @pnpm/pnpr@0.1.0-alpha.24 -c tools/pnpr/pnpr.yaml', ...args].join(' '),
  { cwd: root, stdio: 'inherit', shell: true, env: { ...process.env, PNPR_SECRET: readFileSync(secretFile, 'utf8') } },
)
process.exit(status ?? 1)
