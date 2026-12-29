// 反例：为了避免死循环，第二次就直接放行。AI 只要再说一遍“完成了”就能过关。
import { spawnSync } from 'node:child_process'
import { text } from 'node:stream/consumers'

const { stop_hook_active } = JSON.parse(await text(process.stdin))
if (!stop_hook_active && spawnSync('node --run check', { shell: true }).status !== 0) {
  console.error('Checks failed. Fix them.')
  process.exitCode = 2
}
