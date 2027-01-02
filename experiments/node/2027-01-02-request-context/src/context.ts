import { AsyncLocalStorage } from 'node:async_hooks'

// 只用来记日志和统计。权限判断用的 userId 要当参数传，见 docs.ts。
export type RequestContext = {
  readonly requestId: string
  readonly userId: string
  readonly usage: { inputTokens: number; outputTokens: number; complete: boolean }
}

const storage = new AsyncLocalStorage<RequestContext | undefined>()

export const createContext = (requestId: string, userId: string): RequestContext => ({
  requestId,
  userId,
  usage: { inputTokens: 0, outputTokens: 0, complete: true },
})

export const currentContext = () => storage.getStore()
export const runWithContext = <T>(context: RequestContext, fn: () => T): T => storage.run(context, fn)

/** 给多个请求共用的工作（批量查询、定时器）用：不让它记到碰巧触发它的那个请求头上。 */
export const runOutsideRequest = <T>(fn: () => T): T => storage.run(undefined, fn)

/**
 * 生成器的代码在被读取时才执行，用的是读取方的上下文，不是创建时的。
 * 这里记住创建时的上下文，每次读取都切回去。return 也要包，因为 finally 在那里执行。
 */
export function keepContext<T>(source: AsyncGenerator<T, void, void>): AsyncIterableIterator<T, void, void> {
  const inCreatorContext = AsyncLocalStorage.snapshot()
  return {
    next: () => inCreatorContext(() => source.next()),
    return: () => inCreatorContext(() => source.return()),
    [Symbol.asyncIterator]() {
      return this
    },
  }
}
