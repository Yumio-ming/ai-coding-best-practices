// 抓取一个由模型或用户给出的网址，只允许连到公网。
import type { LookupAddress } from 'node:dns'
import { lookup as systemLookup } from 'node:dns/promises'
import { isIP, type LookupFunction } from 'node:net'
import { Agent, fetch } from 'undici'
import { isPublicAddress } from './address.ts'

/** 只有这种错误的文字可以给模型看。 */
export class FetchRefused extends Error {}

export type Resolve = (hostname: string) => Promise<LookupAddress[]>

export type SafeFetchOptions = {
  resolve?: Resolve
  isAllowed?: (address: string) => boolean
  allowedPorts?: string[]
  maxBytes?: number
  maxRedirects?: number
  timeoutMs?: number
}

export type Page = { url: string; status: number; text: string; truncated: boolean }

// 域名不存在和域名指向内网，用同一句话，免得被拿来试探内网有哪些主机。
const NOT_PUBLIC = 'This host does not exist or is not a public website. Do not retry it.'
const TEXT_TYPE = /^(text\/|application\/(json|xml|xhtml\+xml)\b)/i

export function createSafeFetch(options: SafeFetchOptions = {}) {
  const {
    resolve = (hostname) => systemLookup(hostname, { all: true }),
    isAllowed = isPublicAddress,
    allowedPorts = ['80', '443'],
    maxBytes = 200_000,
    maxRedirects = 3,
    timeoutMs = 10_000,
  } = options

  // 关卡 1：域名。检查和连接用的是同一次解析结果，中间没有机会换地址。
  const guardedLookup: LookupFunction = (hostname, lookupOptions, callback) => {
    resolve(hostname).then(
      (addresses) => {
        const first = addresses[0]
        if (!first || !addresses.every((a) => isAllowed(a.address))) {
          callback(new FetchRefused(NOT_PUBLIC), '')
        } else if (lookupOptions.all) callback(null, addresses)
        else callback(null, first.address, first.family)
      },
      () => callback(new FetchRefused(NOT_PUBLIC), ''),
    )
  }
  const dispatcher = new Agent({ connect: { lookup: guardedLookup } })

  // 关卡 2：网址本身。直接写 IP 时 Node 不会调用 lookup，必须在这里查。
  function checkUrl(input: string, base?: string): URL {
    const url = URL.parse(input, base)
    if (!url) throw new FetchRefused('Not a valid absolute URL.')
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchRefused('Only http and https are allowed.')
    if (url.username || url.password) throw new FetchRefused('URLs with a username or password are not allowed.')
    const port = url.port || (url.protocol === 'https:' ? '443' : '80')
    if (!allowedPorts.includes(port)) throw new FetchRefused(`Port ${port} is not allowed.`)
    // new URL 已经把 2130706433、0x7f.1 这类写法统一成 127.0.0.1。
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (isIP(host) && !isAllowed(host)) throw new FetchRefused(NOT_PUBLIC)
    return url
  }

  async function safeFetch(input: string): Promise<Page> {
    const signal = AbortSignal.timeout(timeoutMs) // 所有跳转和正文共用一个时限
    let url = checkUrl(input)
    try {
      for (let hop = 0; hop <= maxRedirects; hop++) {
        // 关卡 3：跳转。自己处理，每一跳都重新过前两关。
        const response = await fetch(url, { dispatcher, signal, redirect: 'manual' })
        const location = response.headers.get('location')
        if (response.status >= 300 && response.status < 400 && location) {
          await response.body?.cancel()
          url = checkUrl(location, url.href)
          continue
        }
        const type = response.headers.get('content-type') ?? ''
        if (!TEXT_TYPE.test(type)) {
          await response.body?.cancel()
          throw new FetchRefused('Only text pages can be read.')
        }
        return { url: url.href, status: response.status, ...(await readLimited(response.body, maxBytes)) }
      }
    } catch (error) {
      if (error instanceof FetchRefused) throw error
      if (signal.aborted) throw new FetchRefused(`The page took longer than ${timeoutMs} ms.`)
      // fetch 把 lookup 里的错误包在 cause 里。
      if (error instanceof Error && error.cause instanceof FetchRefused) throw error.cause
      throw error
    }
    throw new FetchRefused(`More than ${maxRedirects} redirects.`)
  }

  return Object.assign(safeFetch, { close: () => dispatcher.close() })
}

// 关卡 4：大小。按解压后的字节数算，够了就停，不看 Content-Length。
async function readLimited(body: AsyncIterable<Uint8Array> | null, maxBytes: number) {
  const chunks: Uint8Array[] = []
  let size = 0
  let truncated = false
  for await (const chunk of body ?? []) {
    const room = maxBytes - size
    chunks.push(chunk.subarray(0, room))
    size += Math.min(chunk.length, room)
    if (chunk.length > room) {
      truncated = true
      break // 退出循环会取消剩下的下载
    }
  }
  return { text: new TextDecoder().decode(Buffer.concat(chunks)), truncated }
}
