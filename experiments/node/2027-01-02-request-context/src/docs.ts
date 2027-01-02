import { currentContext, runOutsideRequest } from './context.ts'
import type { Log } from './log.ts'

export type DocKey = { userId: string; docId: string }
/** 按顺序返回每个 key 的内容；没有权限或不存在时是 null。 */
export type QueryDocs = (keys: DocKey[]) => Promise<(string | null)[]>

type Job = {
  key: DocKey
  requestId: string | undefined
  resolve: (doc: string | null) => void
  reject: (error: unknown) => void
}

// 把几毫秒内来自不同请求的查询合并成一次。
export function createDocLoader(query: QueryDocs, log: Log) {
  let queue: Job[] = []

  async function flush() {
    const jobs = queue
    queue = []
    log('docs_query', { count: jobs.length, requestIds: [...new Set(jobs.map((job) => job.requestId))] })
    try {
      const docs = await query(jobs.map((job) => job.key))
      jobs.forEach((job, i) => job.resolve(docs[i] ?? null))
    } catch (error) {
      for (const job of jobs) job.reject(error)
    }
  }

  // userId 是参数：合并之后，每个 key 仍然带着自己的用户。
  return (key: DocKey) =>
    new Promise<string | null>((resolve, reject) => {
      queue.push({ key, requestId: currentContext()?.requestId, resolve, reject })
      // 定时器会继承第一个请求的上下文，所以要在请求之外启动。
      if (queue.length === 1) runOutsideRequest(() => setTimeout(flush, 5))
    })
}
