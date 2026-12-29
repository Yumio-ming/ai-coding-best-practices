// 反例：退出码对了，但只认正斜杠。Windows 上的路径是反斜杠，永远匹配不到。
import { readInput } from '../template/.claude/hooks/shared.mts'

const { tool_input } = await readInput()
if (String(tool_input?.file_path).includes('/.github/workflows/')) {
  console.error('This file is protected')
  process.exitCode = 2
}
