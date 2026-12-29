// 反例：只要没通过就一直拦。AI 每次调用工具都会重置 Claude Code 的次数上限，所以可能停不下来。
import { spawnSync } from 'node:child_process'

if (spawnSync('node --run check', { shell: true }).status !== 0) {
  console.error('Checks failed. Fix them.')
  process.exitCode = 2
}
