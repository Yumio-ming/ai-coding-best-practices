// 反例：看起来能用，测试会证明每一处的问题。不要照抄。
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'

export function createNaiveServer(root: string) {
  const server = new McpServer({ name: 'naive-docs', version: '1.0.0' })

  server.registerTool(
    'read_doc',
    { inputSchema: z.object({ path: z.string(), maxLines: z.number().optional() }) },
    async ({ path, maxLines }) => {
      const file = resolve(root, path)
      // 问题 1：docs-private 也以 docs 开头；而且没有检查链接指向哪里。
      if (!file.startsWith(resolve(root))) throw new Error('Outside the docs directory')
      const lines = (await readFile(file, 'utf8')).split('\n')
      // 问题 2：不传 maxLines 就返回整个文件；参数名写错时，SDK 会悄悄丢掉它。
      return { content: [{ type: 'text', text: lines.slice(0, maxLines).join('\n') }] }
    },
  )

  server.registerTool('list_docs', {}, async () => {
    // 问题 3：异常的原文会直接交给模型，里面有服务器的绝对路径。
    const names = await readdir(join(root))
    return { content: [{ type: 'text', text: names.join('\n') }] }
  })

  server.registerTool('slow_report', {}, async () => {
    // 问题 4：没有换行的输出会和协议消息连成一行，客户端读不出回复。
    process.stdout.write('building report... ')
    return { content: [{ type: 'text', text: 'done' }] }
  })

  return server
}
