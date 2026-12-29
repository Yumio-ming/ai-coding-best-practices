import { text } from 'node:stream/consumers'

/** 不许 AI 改的文件。按自己的项目修改；路径一律小写、用正斜杠。 */
const PROTECTED = [
  /(^|\/)\.github\/workflows\//,
  /(^|\/)\.claude\/(hooks\/|settings\.json$)/, // 否则 AI 可以直接改掉这些规则
  /(^|\/)\.env(\.(?!example$)[^/]+)?$/,
]

export function isProtected(path: string) {
  // Windows 传来的是反斜杠，而且文件名不分大小写。
  const normalized = path.replaceAll('\\', '/').toLowerCase()
  return PROTECTED.some((pattern) => pattern.test(normalized))
}

export type HookInput = {
  hook_event_name: string
  session_id: string
  cwd: string
  tool_input?: Record<string, unknown>
}

export async function readInput() {
  return JSON.parse(await text(process.stdin)) as HookInput
}
