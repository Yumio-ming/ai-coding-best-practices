// 启动生产构建和一个真实浏览器（本机的 Edge 或 Chrome）。先运行 build。
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer, type AddressInfo } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium, type Browser, type Page, type Route } from 'playwright-core'

/** 浏览器和 fetch 会拒绝 1723、6000 等端口。10081 以上没有被禁用的，太小就重新取。 */
async function freePort(): Promise<number> {
  const probe = createServer().listen(0)
  await once(probe, 'listening')
  const { port } = probe.address() as AddressInfo
  // 先取下一个再关闭，这样不会又拿到同一个。
  const usable = port > 10_080 ? port : await freePort()
  probe.close()
  return usable
}

async function launch(): Promise<Browser> {
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({ channel })
    } catch {}
  }
  throw new Error('没有找到 Edge 或 Chrome，请先安装其中一个')
}

export async function startApp() {
  const port = await freePort()
  const origin = `http://localhost:${port}`
  const bin = createRequire(import.meta.url).resolve('next/dist/bin/next')
  const server = spawn(process.execPath, [bin, 'start', '-p', String(port)])
  let output = ''
  server.stdout.on('data', (chunk) => (output += chunk))
  server.stderr.on('data', (chunk) => (output += chunk))
  const stopServer = async () => {
    if (server.exitCode !== null) return
    server.kill()
    await once(server, 'exit')
  }

  try {
    for (let i = 0; !(await fetch(`${origin}/tickets`).then((r) => r.ok, () => false)); i++) {
      if (server.exitCode !== null || i > 150) throw new Error(`服务器启动失败，先运行 build：\n${output}`)
      await sleep(100)
    }
    const browser = await launch()
    return {
      origin,
      async open(path: string): Promise<Page> {
        const page = await browser.newPage()
        page.setDefaultTimeout(5_000)
        await page.goto(origin + path, { waitUntil: 'networkidle' })
        return page
      },
      newPage: () => browser.newPage(),
      /** 标题以 title 开头的记录。每个测试用不同的标题，互不影响。 */
      async saved(title: string): Promise<string[]> {
        const html = await fetch(`${origin}/tickets`).then((r) => r.text())
        return [...html.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]!).filter((row) => row.startsWith(title))
      },
      async stop() {
        await browser.close()
        await stopServer()
      },
    }
  } catch (error) {
    await stopServer()
    throw error
  }
}

export async function fill(page: Page, title: string, details = '点击导出后页面一直转圈') {
  await page.getByLabel('标题').fill(title)
  await page.getByLabel('分类').selectOption('bug')
  await page.getByLabel('说明').fill(details)
}

export const values = async (page: Page) => [
  await page.getByLabel('标题').inputValue(),
  await page.getByLabel('分类').inputValue(),
  await page.getByLabel('说明').inputValue(),
]

export const submit = (page: Page) => page.getByRole('button').click()

export const says = (page: Page, text: string) =>
  page.getByRole('status').filter({ hasText: text }).waitFor()

/** 只对下一次表单提交做手脚，之后恢复正常。 */
export async function nextSubmit(page: Page, handle: (route: Route) => Promise<void>) {
  let used = false
  await page.route('**/*', async (route) => {
    if (used || route.request().method() !== 'POST') return route.fallback()
    used = true
    await handle(route)
  })
}

export const offline = (route: Route) => route.abort()

/** 服务器处理完了，但响应在路上丢了。 */
export async function loseResponse(route: Route) {
  await route.fetch()
  await route.abort()
}

/** 连续触发两次提交，中间不给 React 重新渲染的机会。 */
export const submitTwice = (page: Page) =>
  page.locator('form').evaluate((form: HTMLFormElement) => {
    form.requestSubmit()
    form.requestSubmit()
  })
