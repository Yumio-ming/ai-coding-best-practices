import { randomUUID } from 'node:crypto'
import type { CallToolResult } from '@modelcontextprotocol/server'

/** 写给模型看的错误：说清哪里不对、下一步怎么做。 */
export class ToolError extends Error {}

/** 只有 ToolError 的文字会交给模型；其他异常写进 stderr，模型只拿到编号。 */
export function guarded<Args>(tool: string, run: (args: Args) => Promise<string>) {
  return async (args: Args): Promise<CallToolResult> => {
    try {
      return { content: [{ type: 'text', text: await run(args) }] }
    } catch (error) {
      let text: string
      if (error instanceof ToolError) {
        text = error.message
      } else {
        const ref = randomUUID().slice(0, 8)
        console.error(`[${ref}] ${tool} failed:`, error)
        text = `Internal error (ref ${ref}). Do not retry; tell the user to check the server log.`
      }
      return { content: [{ type: 'text', text }], isError: true }
    }
  }
}
