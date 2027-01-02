# 请求上下文：日志和 token 记到正确的请求上

**解决什么问题**：月底账单涨了，想知道是谁、哪个请求花的，日志里却查不到。把请求编号一层层传下去太麻烦，放全局变量又会在并发时记错人。Node 的 `AsyncLocalStorage` 能让一次请求里的所有代码拿到同一份信息，但流式回答和批量查询会让它悄悄失效：回答一切正常，用量却是 0。

**做法**

1. 请求进来、确认身份之后，用 `run` 包住整个处理过程。不用全局变量，也不用仍是实验性的 `enterWith`。
2. 流式回答用的生成器，要包一层 `keepContext`。它的代码在被读取时才执行，那时已经在 `run` 外面了。
3. 总用量在流结束时的 `finally` 里记，不在 handler 返回时记。那时回答还没开始生成。
4. 所有模型调用走同一个入口，在那里记用量。用户中途离开也记，并标明数字不完整。
5. 上下文只用来记日志和统计。**权限判断用的 `userId` 一律当参数传。**
6. 多个请求共用的工作（批量查询、定时器）放到请求之外启动，日志里列出所有相关的请求编号。
7. 找不到上下文时不要让请求失败，但要记一条日志并报警。

**可复制的例子**

```ts
import { AsyncLocalStorage } from 'node:async_hooks'

const storage = new AsyncLocalStorage<RequestContext | undefined>()
export const currentContext = () => storage.getStore()
export const runWithContext = <T>(context: RequestContext, fn: () => T): T => storage.run(context, fn)
export const runOutsideRequest = <T>(fn: () => T): T => storage.run(undefined, fn)

// 记住创建时的上下文，每次读取都切回去
export function keepContext<T>(source: AsyncGenerator<T, void, void>): AsyncIterableIterator<T, void, void> {
  const inCreatorContext = AsyncLocalStorage.snapshot()
  return {
    next: () => inCreatorContext(() => source.next()),
    return: () => inCreatorContext(() => source.return()), // finally 在这里执行
    [Symbol.asyncIterator]() { return this },
  }
}

// 接口里
return runWithContext(createContext(requestId, userId), () =>
  new Response(ReadableStream.from(keepContext(encode(reply(deps, { ...input, userId, request }))))),
)
```

这是节选。完整代码见 [`context.ts`](../../experiments/node/2027-01-02-request-context/src/context.ts)、[`handler.ts`](../../experiments/node/2027-01-02-request-context/src/handler.ts) 和 [`ai.ts`](../../experiments/node/2027-01-02-request-context/src/ai.ts)。

**让 AI 审查时用的提示词**

```text
找出项目里所有使用 AsyncLocalStorage 或用全局变量保存“当前用户、当前请求”的地方。
重点检查四处：流式响应的生成器、定时器、合并多个请求的批量查询、请求结束时的统计。
逐个说明代码真正执行时处在哪个请求里，有没有用它来判断权限。
先写两个用户并发的测试复现问题，再修改。
```

**实测结果**：[可运行的例子](../../experiments/node/2027-01-02-request-context/README.md)中 12 项测试全部通过。20 人同时提问，每个人的用量都和假服务自己的账一致。三个反例都能复现：全局变量把用量全记到最后一个人头上；流式回答正常但用量为 0；批量查询让 b 读到了只有 a 能看的文档。在真实的 Next.js 16.5.3 里，流式回答同样会丢上下文，加上 `keepContext` 后正常。模型是本地假服务，没有调用真实 API；提示词的效果尚未实测。

**不适用**：

- 脚本或调用层数很少的小服务，直接传参数更清楚。
- 上下文出不了当前进程。任务放进队列或调用别的服务时，要把请求编号写进消息里。
- 已经用了 OpenTelemetry 的项目，请求编号可以用它的 trace ID。它能否避开流式回答的问题，这里没有验证。
- 日志里的用量适合查原因，不能当账单。进程崩溃会丢记录，用户中途离开时的输出数量也不准。

**来源**：[Node.js 22：AsyncLocalStorage](https://nodejs.org/docs/latest-v22.x/api/async_context.html)、[Node.js 最新版文档](https://nodejs.org/api/async_context.html)

**最后验证**：2027-01-02，Node.js 22.23.1 / 24.24.0 / 26.15.1，TypeScript 7.1.2，@anthropic-ai/sdk 1.25.0
