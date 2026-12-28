// 启动 Next.js 生产构建，并像浏览器一样读页面、提交表单。先运行 build。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer, type AddressInfo } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

async function freePort() {
  const probe = createServer().listen(0)
  await once(probe, 'listening')
  const { port } = probe.address() as AddressInfo
  probe.close()
  return port
}

const require = createRequire(import.meta.url)
// Next.js 内部模块，浏览器端就是用它编码参数的。只在测试里用，升级 Next.js 后可能要改。
const { encodeReply } = require('next/dist/compiled/react-server-dom-turbopack/client.node') as {
  encodeReply(args: unknown[]): Promise<FormData | string>
}

const nameIn = (html: string, id: string) => html.match(new RegExp(`data-id="${id}" data-name="([^"]*)"`))?.[1]

export async function startApp(env: Record<string, string>) {
  const port = await freePort()
  const origin = `http://localhost:${port}`
  const bin = require.resolve('next/dist/bin/next')
  const child = spawn(process.execPath, [bin, 'start', '-p', String(port)], { env: { ...process.env, ...env } })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))

  const page = (path: string) => fetch(origin + path).then((r) => r.text())
  for (let i = 0; ; i++) {
    if (child.exitCode !== null || i > 150) {
      child.kill()
      throw new Error(`服务器启动失败，先运行 build：\n${output}`)
    }
    if (await fetch(`${origin}/api/webhook`, { method: 'POST' }).then(() => true, () => false)) break
    await sleep(100)
  }

  // 从别的商品页取表单编号，这样提交前不会顺带把要测的商品放进缓存。
  const actionId = async (form: string) => {
    const id = (await page('/products/for-form')).match(new RegExp(`data-form="${form}"[^>]*>.*?ACTION_ID_([0-9a-f]+)"`, 's'))?.[1]
    assert.ok(id, `页面里没有表单 ${form}`)
    return id
  }

  return {
    origin,
    output: () => output,
    detail: async (id: string) => nameIn(await page(`/products/${id}`), id),
    list: async (id: string) => nameIn(await page('/'), id),
    /**
     * 提交表单，返回响应里带回的新名称；响应没有带回页面时是 undefined。
     * 请求与页面加载完 JavaScript 后相同：用 fetch 提交，并带 Next-Action。
     */
    async submit(form: string, id: string, name: string) {
      const data = new FormData()
      data.set('id', id)
      data.set('name', name)
      const response = await fetch(`${origin}/products/${id}`, {
        method: 'POST',
        headers: { origin, accept: 'text/x-component', 'next-action': await actionId(form) },
        body: await encodeReply([data]),
      })
      assert.equal(response.status, 200)
      return (await response.text()).match(new RegExp(`"data-id":"${id}","data-name":"([^"]*)"`))?.[1]
    },
    stop: async () => {
      if (child.exitCode !== null) return
      child.kill()
      await once(child, 'exit')
    },
  }
}
