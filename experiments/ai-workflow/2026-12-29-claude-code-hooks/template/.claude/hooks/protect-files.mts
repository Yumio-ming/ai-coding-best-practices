// PreToolUse：改文件之前检查路径。退出码 2 才是拦截；抛错时退出码是 1，靠 onFailure: "block" 拦住。
import { isProtected, readInput } from './shared.mts'

const { tool_input } = await readInput()
const path = tool_input?.file_path ?? tool_input?.notebook_path
if (typeof path !== 'string') throw new Error('Hook input has no file path')

if (isProtected(path)) {
  console.error(`${path} is protected. Do not change it by other means. Tell the user what you wanted to change and why.`)
  process.exitCode = 2
}
