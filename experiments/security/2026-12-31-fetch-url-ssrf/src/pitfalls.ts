// 反例：看起来有检查，测试会证明每一处的漏洞。不要照抄。
import { isIP, type LookupFunction } from 'node:net'
import { Agent, fetch } from 'undici'
import type { Resolve } from './safe-fetch.ts'

type Env = { resolve: Resolve; isAllowed: (address: string) => boolean }

// 反例里的 DNS 也换成测试用的，但不做任何检查，相当于系统默认的解析。
function plainAgent(resolve: Resolve) {
  const lookup: LookupFunction = (hostname, options, callback) => {
    resolve(hostname).then(
      (list) => (options.all ? callback(null, list) : callback(null, list[0]!.address, list[0]!.family)),
      (error) => callback(error, ''),
    )
  }
  return new Agent({ connect: { lookup } })
}

/** 反例 1：只看网址的文字，然后让 fetch 自己跟随跳转。 */
export async function checkTextOnly(input: string, { resolve }: Env) {
  const { hostname } = new URL(input)
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(hostname)) {
    throw new Error('blocked')
  }
  return (await fetch(input, { dispatcher: plainAgent(resolve) })).text()
}

/** 反例 2：先解析域名检查一遍，再把域名交给 fetch。fetch 会重新解析。 */
export async function checkThenFetch(input: string, { resolve, isAllowed }: Env) {
  const host = new URL(input).hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host }] : await resolve(host)
  if (!addresses.every((a) => isAllowed(a.address))) throw new Error('blocked')
  return (await fetch(input, { dispatcher: plainAgent(resolve), redirect: 'error' })).text()
}

/** 反例 3：只在 lookup 里检查。网址直接写 IP 时，lookup 不会被调用。 */
export async function checkInLookupOnly(input: string, { resolve, isAllowed }: Env) {
  const checked: Resolve = async (hostname) => {
    const addresses = await resolve(hostname)
    if (!addresses.every((a) => isAllowed(a.address))) throw new Error('blocked')
    return addresses
  }
  return (await fetch(input, { dispatcher: plainAgent(checked), redirect: 'error' })).text()
}
