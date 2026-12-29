import { Writable } from 'node:stream'
import type { McpServer } from '@modelcontextprotocol/server'
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio'

/**
 * stdout 只留给协议。真正的写入口交给 SDK，其他代码（包括依赖）写 stdout 时改道 stderr。
 * 管不到继承了 stdout 的子进程：启动子进程时不要用 stdio: 'inherit'。
 */
function reserveStdout(): Writable {
  const write = process.stdout.write.bind(process.stdout)
  const protocol = new Writable({
    write: (chunk: Buffer, _encoding, done) => void write(chunk, done),
  })
  process.stdout.on('error', () => {}) // 客户端已断开；同一个错误会经 done 交给 SDK
  process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write
  return protocol
}

export function serve(factory: () => McpServer) {
  const transport = new StdioServerTransport(process.stdin, reserveStdout())
  return serveStdio(factory, {
    transport,
    onerror: (error) => console.error('MCP connection error:', error),
  })
}
