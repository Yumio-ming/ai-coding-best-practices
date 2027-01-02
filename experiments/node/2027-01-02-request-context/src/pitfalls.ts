// 反例，不要照抄。
import { randomUUID } from 'node:crypto'
import { createContext, currentContext, runWithContext } from './context.ts'
import type { DocKey, QueryDocs } from './docs.ts'
import { type Deps, encode, reply } from './handler.ts'
import type { Log } from './log.ts'

/** 反例 1：把当前请求放在全局变量里。下一个请求一来就被覆盖。 */
let currentUser = ''
export async function askWithGlobal(userId: string, ask: () => Promise<number>, log: Log) {
  currentUser = userId
  const tokens = await ask()
  log('usage', { userId: currentUser, tokens })
}

/** 反例 2：用了 run，但流是在 run 外面读的；总数又在 handler 返回时就记了。 */
export function handleWithLostContext(deps: Omit<Deps, 'authenticate'>, userId: string, question: string, request: Request) {
  return runWithContext(createContext(randomUUID(), userId), () => {
    const body = encode(reply(deps, { question, docId: 'd1', userId, request }))
    const response = new Response(ReadableStream.from(body))
    deps.log('request_returned', { ...currentContext()?.usage })
    return response
  })
}

/** 反例 3：批量查询时才从上下文里取用户。定时器带着第一个请求的上下文，于是所有人都用第一个人的权限。 */
export function createLeakyDocLoader(query: QueryDocs) {
  let queue: { docId: string; resolve: (doc: string | null) => void }[] = []

  async function flush() {
    const jobs = queue
    queue = []
    const userId = currentContext()!.userId
    const docs = await query(jobs.map(({ docId }): DocKey => ({ userId, docId })))
    jobs.forEach((job, i) => job.resolve(docs[i] ?? null))
  }

  return (docId: string) =>
    new Promise<string | null>((resolve) => {
      queue.push({ docId, resolve })
      if (queue.length === 1) setTimeout(flush, 5)
    })
}
