# 流式回答：用户离开时，真正停止生成

**解决什么问题**：用户点了“停止”或关掉页面，浏览器不再显示，服务端却可能还在让模型继续写。另一个问题是，流式响应一开始就返回了 200，中途出错时，页面可能把半截回答当成说完了。

**做法**

1. 把 `request.signal` 一路传给模型调用，并加上总超时。只写 `ReadableStream` 的 `cancel()` 不够：模型思考期间停不下来。
2. 用最后一个事件说明结局：`done` 带停止原因，`error` 表示失败。浏览器两个都没等到，就按中断处理。
3. 分清三种结局：说完、用户取消、出错。只有说完的才能当完整回答保存。
4. 循环结束后再调用 `finalMessage()`，并检查 `stop_reason`：只有 `end_turn` 才是正常说完。
5. 用 `client.messages.stream()`。`create({ stream: true })` 被取消，或上游没说完就断开时，循环都会安静地结束，不抛错。
6. 浏览器端在三处取消：点停止、问新问题、组件卸载。
7. 部署在 Vercel 时，要在 `vercel.json` 里为接口开启 `supportsCancellation`，默认是关的。

**可复制的例子**

```ts
// 服务端：answer() 里
const stream = client.messages.stream(params, {
  signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
})
try {
  for await (const event of stream) { /* 逐段 yield { type: 'text', text } */ }
  const { stop_reason } = await stream.finalMessage() // 上游没说完就断开时，这里会抛错
  yield { type: 'done', stopReason: stop_reason ?? 'unknown' }
} catch (error) {
  if (signal.aborted) return // 用户已离开，不算故障
  yield { type: 'error', message: '回答中断了，请重试' }
}

// Route Handler：signal 就是 request.signal
return new Response(toNdjson(answer(client, question, { signal: request.signal, onEnd })))
```

```json
{ "functions": { "app/api/**/route.ts": { "supportsCancellation": true } } }
```

**让 AI 审查时用的提示词**

```text
找出所有流式返回模型输出的接口。对每一个列出：request.signal 传到了哪一层、
有没有总超时、上游中途报错时浏览器会收到什么、什么条件下回答会被存成“完整”。
有缺口的，先用会记录断开时间的假上游写一个失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-27-streaming-cancellation/README.md)中 15 项测试全部通过。同样是中途离开，推荐写法的上游发了 3 个字就停，反例把 200 个字全部发完。模型回复是构造的，没有调用真实 API；Vercel 的设置和提示词的效果尚未实测。

**不适用**：离开后仍要继续的任务，例如生成长报告，应改用后台任务，让用户回来再取结果。带工具调用时，取消不会撤销已经执行的操作，要另外处理。

**来源**：[Claude 流式输出](https://platform.claude.com/docs/en/build-with-claude/streaming)、[Vercel：取消请求](https://vercel.com/docs/functions/functions-api-reference#cancel-requests)、[Next.js：流式响应](https://nextjs.org/docs/app/guides/streaming)，以及 Next.js 16.5.3 和 @anthropic-ai/sdk 1.25.0 的源码

**最后验证**：2026-12-27，Next.js 16.5.3，@anthropic-ai/sdk 1.25.0
