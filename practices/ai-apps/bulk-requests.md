# 批量调用 Claude：限并发、一起等、能续跑

**解决什么问题**：用 `Promise.all` 处理几百条数据，会瞬间把请求全部发出去，容易触发限流。任何一条失败，其余结果也拿不到，但已经完成的照样计费。

**先选路线**：不急着要结果，就用 [Message Batches API](https://platform.claude.com/docs/en/build-with-claude/batch-processing)：半价，多数 1 小时内完成，最长 24 小时。需要边处理边用结果时，再用下面的做法。

**做法**

1. 固定几个 worker 轮流领任务，不要一次全发。并发数从小开始。
2. 完成一条就写一条到文件。重新运行时跳过已完成的。
3. 用 id 加完整请求参数算出键。改了提示词或模型，就会重新请求，不会误用旧结果。
4. 重试交给 SDK，用 `maxRetries` 调次数，外面不要再套一层。
5. 用 SDK 中间件共享 `retry-after`：一个请求被限流，其他请求也一起等。
6. 分清两种失败。单条的问题记下来继续做；密钥、账单、支出上限这类问题，换哪条都会失败，要让整批停下。
7. 再加一道保险：连续失败 5 条就停。

**可复制的例子**

```ts
// 所有请求共用的闸门
function pauseTogether(): Middleware {
  let pausedUntil = 0
  return async (request, next) => {
    while (pausedUntil > Date.now()) await sleep(pausedUntil - Date.now())
    const response = await next(request)
    const seconds = Number(response.headers.get('retry-after'))
    if (response.status === 429 && seconds > 0) {
      pausedUntil = Math.max(pausedUntil, Date.now() + seconds * 1000)
    }
    return response // 重试仍由 SDK 负责
  }
}
const client = new Anthropic({ maxRetries: 5, middleware: [pauseTogether()] })

// 几个 worker 共用一个队列
async function worker() {
  for (let item; !stopped && (item = todo.shift()); ) { /* 请求 → 立刻保存 */ }
}
await Promise.all(Array.from({ length: 4 }, worker))
```

完整代码还处理了支出上限、写到一半的文件和手动停止，见 [`bulk.ts`](../../experiments/ai-apps/2026-12-28-bulk-requests/src/bulk.ts)、[`gate.ts`](../../experiments/ai-apps/2026-12-28-bulk-requests/src/gate.ts) 和 [`store.ts`](../../experiments/ai-apps/2026-12-28-bulk-requests/src/store.ts)。

**让 AI 审查时用的提示词**

```text
找出所有循环或批量调用模型的代码。对每一处列出：最多同时发几个请求、
一共有几层重试、一条失败后其他结果去了哪里、进程中途退出后重跑会重复请求哪些、
到了支出上限会不会继续发。有缺口的，先用本地假服务写一个失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-28-bulk-requests/README.md)中 16 项测试全部通过。4 个 worker 遇到限流时，有闸门只被拒 1 次，没有闸门被拒 4 次。进程被强行结束后续跑，存过的结果没有重复请求。限流和回复都是构造的，没有调用真实 API；提示词的效果尚未实测。

**不适用**：多台机器或多个进程同时跑时，这个闸门和结果文件都不共享，要换成数据库和任务队列。如果每条任务还会写数据库或发邮件，需要另外防止重复执行，见 [LangGraph：批准后只执行一次](langgraph-human-approval.md)。

**来源**：[限流规则](https://platform.claude.com/docs/en/api/rate-limits)、[错误与重试](https://platform.claude.com/docs/en/api/errors)、[SDK 中间件](https://platform.claude.com/docs/en/cli-sdks-libraries/middleware)、[Message Batches](https://platform.claude.com/docs/en/build-with-claude/batch-processing)，以及 @anthropic-ai/sdk 1.25.0 的源码

**最后验证**：2026-12-28，@anthropic-ai/sdk 1.25.0，Node.js 22.23.1
