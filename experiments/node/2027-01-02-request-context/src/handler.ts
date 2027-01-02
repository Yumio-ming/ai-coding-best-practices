import { randomUUID } from 'node:crypto'
import type { createAi } from './ai.ts'
import { createContext, currentContext, keepContext, runWithContext } from './context.ts'
import type { createDocLoader } from './docs.ts'
import type { Log } from './log.ts'

export type Deps = {
  ai: ReturnType<typeof createAi>
  loadDoc: ReturnType<typeof createDocLoader>
  log: Log
  /** 从已验证的会话里取用户，不要相信请求自己声称的身份。 */
  authenticate: (request: Request) => Promise<string | null>
}

// 参数和返回值都是标准的 Request / Response，与 Next.js Route Handler 的写法相同。
export function createHandler({ authenticate, ...deps }: Deps) {
  return async (request: Request): Promise<Response> => {
    const userId = await authenticate(request)
    if (!userId) return new Response('请先登录', { status: 401 })
    const input = parseInput(await request.json().catch(() => null))
    if (!input) return new Response('请求格式不对', { status: 400 })

    const requestId = randomUUID()
    return runWithContext(createContext(requestId, userId), () => {
      // 这里返回时回答还没开始生成，读取发生在 run 外面，所以必须 keepContext。
      const body = keepContext(encode(reply(deps, { ...input, userId, request })))
      return new Response(ReadableStream.from(body), {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'x-request-id': requestId },
      })
    })
  }
}

type Input = { question: string; docId: string }

export async function* reply(
  { ai, loadDoc, log }: Omit<Deps, 'authenticate'>,
  // 传整个 request，不要只传 signal：request 被垃圾回收后，Node 22 和 24 的 signal 可能不再触发。
  { question, docId, userId, request }: Input & { userId: string; request: Request },
): AsyncGenerator<string, void, void> {
  let status = 'cancelled' // 读取方提前离开时，会从 yield 直接跳到 finally
  try {
    const [doc, topic] = await Promise.all([
      loadDoc({ userId, docId }),
      ai.ask('topic', `用几个字概括主题：${question}`),
    ])
    yield* ai.stream('answer', `主题：${topic}\n资料：${doc ?? '没有找到'}\n问题：${question}`, request.signal)
    status = 'complete'
  } catch (error) {
    if (!request.signal.aborted) {
      status = 'failed'
      log('request_error', { message: error instanceof Error ? error.message : String(error) })
    }
    throw error // 让连接异常结束，用户才不会把半截回答当成完整的
  } finally {
    // 总数要在回答结束时记，不是在 handler 返回时。
    log('request_done', { status, ...currentContext()?.usage })
  }
}

export async function* encode(source: AsyncGenerator<string, void, void>): AsyncGenerator<Uint8Array, void, void> {
  const encoder = new TextEncoder()
  for await (const text of source) yield encoder.encode(text)
}

function parseInput(value: unknown): Input | null {
  if (typeof value !== 'object' || value === null) return null
  const { question, docId } = value as Record<string, unknown>
  if (typeof question !== 'string' || typeof docId !== 'string') return null
  return question.length > 0 && question.length <= 4000 ? { question, docId } : null
}
