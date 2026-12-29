// 反例：发现问题后抛错。退出码是 1，Claude Code 只提示一下，照样写入。
import { isProtected, readInput } from '../template/.claude/hooks/shared.mts'

const { tool_input } = await readInput()
if (isProtected(String(tool_input?.file_path))) throw new Error('This file is protected')
