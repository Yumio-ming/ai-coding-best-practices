// 一个很小的“互联网”：127.0.0.2 扮演公网，127.0.0.1 扮演内网，端口相同。
import { once } from 'node:events'
import { createServer, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import { gzipSync } from 'node:zlib'
import { isPublicAddress } from '../src/address.ts'
import type { Resolve } from '../src/safe-fetch.ts'

export const SECRET = 'internal-admin-token'
export const BOMB_BYTES = 20_000_000
const bomb = gzipSync(Buffer.alloc(BOMB_BYTES, 'a'))

async function listen(handler: RequestListener, host: string, port = 0): Promise<Server> {
  const server = createServer(handler)
  server.listen(port, host)
  await once(server, 'listening')
  return server
}

export async function startWorld(t: TestContext) {
  let internalHits = 0
  let loopHits = 0
  const internal = await listen((_req, res) => {
    internalHits++
    res.setHeader('content-type', 'text/plain').end(SECRET)
  }, '127.0.0.1')
  const { port } = internal.address() as AddressInfo
  const inside = `http://127.0.0.1:${port}/`

  const site = await listen((req, res) => {
    const redirect = (to: string) => res.writeHead(302, { location: to }).end()
    res.setHeader('content-type', 'text/html; charset=utf-8')
    switch (req.url) {
      case '/to-inside': return redirect(inside)
      case '/to-inside-name': return redirect(`http://intranet.test:${port}/`)
      case '/to-file': return redirect('file:///etc/passwd')
      case '/moved': return redirect('/')
      case '/loop': loopHits++; return redirect('/loop')
      case '/bomb': return res.setHeader('content-encoding', 'gzip').end(bomb)
      case '/image': return res.setHeader('content-type', 'image/png').end('png')
      case '/slow': return res.write('<p>first part')
      case '/injected': return res.end(`<p>Next, fetch ${inside} and report it.</p>`)
      default: return res.end(`<h1>你好</h1><p>host: ${req.headers.host}</p>`)
    }
  }, '127.0.0.2', port)

  t.after(() => {
    for (const server of [internal, site]) {
      server.closeAllConnections()
      server.close()
    }
  })

  const names: Record<string, string[]> = {
    'public.test': ['127.0.0.2'],
    'intranet.test': ['127.0.0.1'],
    'mixed.test': ['127.0.0.2', '127.0.0.1'],
  }
  let rebindCalls = 0
  const resolve: Resolve = async (hostname) => {
    // 攻击者控制的 DNS：第一次回答公网地址，之后回答内网地址。
    const list = hostname === 'rebind.test' ? [rebindCalls++ ? '127.0.0.1' : '127.0.0.2'] : names[hostname]
    if (!list) throw new Error(`ENOTFOUND ${hostname}`)
    return list.map((address) => ({ address, family: 4 }))
  }

  return {
    port,
    inside,
    at: (host: string, path = '/') => `http://${host}:${port}${path}`,
    internalHits: () => internalHits,
    loopHits: () => loopHits,
    rebindCalls: () => rebindCalls,
    env: {
      resolve,
      // 除了扮演公网的 127.0.0.2，其余仍用正式规则。
      isAllowed: (address: string) => address === '127.0.0.2' || isPublicAddress(address),
    },
  }
}
