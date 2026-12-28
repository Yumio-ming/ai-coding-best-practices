import Anthropic from '@anthropic-ai/sdk'
import { stopsEverything } from './errors.ts'
import { pauseTogether } from './gate.ts'
import { keyOf, openStore } from './store.ts'

export type Item = { id: string; text: string }
export type Report = {
  results: Map<string, string>
  failed: { id: string; reason: string }[]
  pending: string[] // 还没处理，下次运行会接着做
  stoppedBy: string | null
}
type Options = { path: string; concurrency: number; maxFailuresInARow?: number; signal?: AbortSignal }

export function createClient(options: { apiKey?: string; baseURL?: string } = {}) {
  return new Anthropic({ ...options, maxRetries: 5, middleware: [pauseTogether()] })
}

export function buildRequest(item: Item) {
  return {
    model: 'claude-sonnet-5-6',
    max_tokens: 2048, // 思考也占用这个额度
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content: `用一句话总结这条用户反馈：\n\n${item.text}` }],
  } satisfies Anthropic.MessageCreateParamsNonStreaming
}

export async function summarizeAll(client: Anthropic, items: Item[], options: Options): Promise<Report> {
  const { path, concurrency, maxFailuresInARow = 5, signal } = options
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new RangeError('concurrency 必须是正整数')
  if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('id 有重复')

  const store = openStore(path)
  const results = new Map<string, string>()
  const failed: Report['failed'] = []
  const todo: { item: Item; key: string }[] = []
  for (const item of items) {
    const key = keyOf(item.id, buildRequest(item))
    const done = store.get(key)
    if (done) results.set(item.id, done.text)
    else todo.push({ item, key })
  }

  const pending = new Set(todo.map(({ item }) => item.id))
  let failuresInARow = 0
  let stoppedBy: string | null = null

  async function worker() {
    // 停止时只是不再领新的；已发出的让它做完，因为钱已经花了。
    while (!stoppedBy && !signal?.aborted) {
      const next = todo.shift()
      if (!next) return
      const { item, key } = next

      let text: string
      try {
        text = await summarize(client, item)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        if (stopsEverything(error)) {
          stoppedBy ??= reason // 不是这一条的错，留在 pending 里
          return
        }
        pending.delete(item.id)
        failed.push({ id: item.id, reason })
        if (++failuresInARow >= maxFailuresInARow) stoppedBy ??= `连续失败 ${failuresInARow} 条：${reason}`
        continue
      }

      // 放在 try 外面：磁盘写不进去时应该直接报错，而不是继续花钱。
      store.add({ key, id: item.id, text })
      results.set(item.id, text)
      pending.delete(item.id)
      failuresInARow = 0
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker))
  return { results, failed, pending: [...pending], stoppedBy: stoppedBy ?? (signal?.aborted ? '手动停止' : null) }
}

async function summarize(client: Anthropic, item: Item): Promise<string> {
  const message = await client.messages.create(buildRequest(item))
  if (message.stop_reason !== 'end_turn') throw new Error(`没有正常说完：${message.stop_reason}`)
  return message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
}
