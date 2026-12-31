// 用正式构建和真实浏览器，测流式显示期间花了多少脚本时间（含首次渲染）。先运行 build。
// 变体依次运行，避免互相抢 CPU；全程约半分钟。
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
const url = server.resolvedUrls!.local[0]!
const browser = await chromium
  .launch({ channel: 'msedge' })
  .catch(() => chromium.launch({ channel: 'chrome' }))

try {
  for (const variant of ['naive', 'inline', 'memo', 'blocks', 'recommended']) {
    const page = await browser.newPage()
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const started = Date.now()
    await page.goto(`${url}?variant=${variant}`)
    await page.waitForSelector('body[data-done]', { timeout: 60_000 })
    const total = (Date.now() - started) / 1000
    const { metrics } = await cdp.send('Performance.getMetrics')
    const script = metrics.find((metric) => metric.name === 'ScriptDuration')!.value
    console.log(`${variant.padEnd(12)} total ${total.toFixed(1)}s  script ${script.toFixed(1)}s`)
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
