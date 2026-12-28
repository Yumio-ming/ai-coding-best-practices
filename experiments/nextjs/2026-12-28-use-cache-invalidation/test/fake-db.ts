// 假数据库：记录每个地址被读了几次，并能让读或写慢下来。
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

export async function fakeDb() {
  const names = new Map<string, string>()
  const reads = new Map<string, number>()
  const gates = new Map<string, { reached: () => void; open: Promise<void> }>()

  const server = createServer(async (request, response) => {
    const path = request.url!
    const id = path.split('/')[2]
    let body = ''
    for await (const chunk of request) body += chunk

    const get = request.method === 'GET'
    const snapshot = () => (id ? { id, name: names.get(id) } : [...names].map(([id, name]) => ({ id, name })))
    if (get) reads.set(path, (reads.get(path) ?? 0) + 1)
    const before = snapshot() // 读的是到达时的值，慢的只是返回

    const key = `${request.method} ${path}`
    const gate = gates.get(key)
    if (gate) {
      gates.delete(key)
      gate.reached()
      await gate.open
    }
    if (!get) names.set(id!, JSON.parse(body).name)
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify(get ? before : snapshot()))
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    set: (id: string, name: string) => void names.set(id, name),
    get: (id: string) => names.get(id),
    reads: (path: string) => reads.get(path) ?? 0,
    /** 卡住下一次匹配的请求；reached 表示它已到达，release 放行。 */
    hold(key: string) {
      const reached = Promise.withResolvers<void>()
      const open = Promise.withResolvers<void>()
      gates.set(key, { reached: reached.resolve, open: open.promise })
      return { reached: reached.promise, release: open.resolve }
    },
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}
