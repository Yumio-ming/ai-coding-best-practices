# 流式回答的取消与中断

对应的做法见[实践](../../practices/ai-apps/streaming-cancellation.md)，代码见[例子](../../experiments/ai-apps/2026-12-27-streaming-cancellation/README.md)。

## 一次回答，其实是两条连接

浏览器到服务端是一条，服务端到 Claude 是另一条。用户关掉页面，断的只是第一条。第二条要不要断，由服务端代码决定，没人写就不会断。

这个问题在页面上完全看不出来：停止按钮有反应，文字也不再增加。只有去看上游，才知道它还在写。所以测试里的假上游会记录自己发了多少字、对方什么时候断开。

## 两种通知，时机不同

浏览器断开时，Next.js 会做两件事（自托管的 Node.js 环境，读自 16.5.3 源码）：

| 通知 | 怎么收到 | 盲区 |
|---|---|---|
| `request.signal` 触发 | 传给下游调用 | 没有传下去就没用 |
| 取消响应体 | `ReadableStream` 的 `cancel()` | 返回响应之前收不到；生成器正在等待时也停不下来 |

第二个盲区容易忽略。`cancel()` 会调用生成器的 `return()`，但生成器正卡在“等上游下一个字”时，`return()` 只能排队，要等这个字到了才生效。模型思考得越久，拖得越久。实测中模拟思考 500 毫秒，就多等了 503 毫秒。

信号则直接断开上游连接，那个等待立刻结束。所以以信号为主，`cancel()` 留作补充：有人在进程内提前停止读取时，它仍然有用。

## 200 不代表成功

状态码在第一个字之前就发出去了，之后出什么错都改不了。这时有三种选择：

- 正常关闭：浏览器以为说完了。这是反例的做法，也最危险。
- 直接断开连接：浏览器能知道出错，但分不清是网络问题还是服务故障。
- 先发一个 `error` 事件再关闭：最清楚，例子用的是这种。

不过 `error` 事件本身也可能发不出来，比如服务器进程崩溃。所以浏览器端还要守住一条：没等到结尾事件，就是没说完。

## SDK 的两种写法，取消时表现相反

在 @anthropic-ai/sdk 1.25.0 中：

- `messages.create({ stream: true })`：取消后循环**正常结束**，不抛错。上游没发结束事件就断开时，也一样。
- `messages.stream()`：取消后抛出 `APIUserAbortError`；上游没说完就断开时，`finalMessage()` 会抛错。

第一种是有意设计的，方便主动停止。但循环后面如果紧跟着“保存回答”，存下的就是半截。

第二种要记得在循环之后调用 `finalMessage()`，完整性是在这里检查的。我原以为它会返回一个 `stop_reason` 为 `null` 的结果，实测才发现是直接抛错，多写的判断就删掉了。

## 为什么用 `pull`，不用 `start`

在 `start` 里写循环，会不管对方读不读，一直往里塞。`pull` 是对方要了才给。

这不只是省内存。Next.js 在 2026-12-15 修复了一个高危漏洞（[GHSA-88fg-wmqf-r2vf](https://github.com/vercel/next.js/security/advisories/GHSA-88fg-wmqf-r2vf)）：对流式的 `GET` 接口发 `HEAD` 请求，如果数据源在没人读取时仍继续生产，内存会无限增长。官方说明，严格按需生产的写法没有这个问题。

例子里的 `pull` 只管到响应体这一层。`messages.stream()` 会先把上游内容收进自己的队列，好在它受 `max_tokens` 和总超时限制，不会无限增长。

## 默认结局为什么是“取消”

`answer()` 一开始就把结局设为 `cancelled`，走到相应的位置才改成 `complete` 或 `failed`。因为消费方提前退出时，代码会从 `yield` 直接跳到 `finally`，中间的语句都不执行。反过来，如果默认值是 `complete`，这条路径就会把半截回答记成完整的。

## 踩过的坑

- 用 `try {} catch {}` 吞掉“控制器已关闭”的报错。这个报错正是在提醒用户已经走了，吞掉它，泄漏就没了痕迹。
- 新问题顶掉旧问题时，旧回答的最后几个字可能写进新回答里。循环里要先看自己是否已被取消，再更新页面。
- 出错信息直接发给浏览器会泄露内部细节。给用户一句话，完整错误进日志。

## 还没验证

- **取消后怎么计费**：查到的官方文档没有说明。本例只证明与上游的连接断开了，不能据此断言省了多少钱。
- Vercel 上的 `supportsCancellation`，只读了文档，没有部署。
- Nginx、CDN 等中间层会不会把断开及时传给服务端，要在自己的环境里测。

来源：[Claude 流式输出](https://platform.claude.com/docs/en/build-with-claude/streaming)、[Vercel：取消请求](https://vercel.com/docs/functions/functions-api-reference#cancel-requests)、[Next.js 12 月安全更新](https://nextjs.org/blog/december-2026-security-release)，以及 Next.js 的 `pipe-readable`、`next-request` 和 SDK 的 `streaming`、`MessageStream` 源码，查阅于 2026-12-27。
