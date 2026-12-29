# MCP 服务器：管住路径、stdout 和返回量

**解决什么问题**：MCP 服务器把本机的文件和接口交给模型使用，参数由模型填写。能跑通的写法，可能同时会读到目录外的文件、一次塞给模型几十万字符，或者因为一行调试输出而卡住。

**做法**

1. 路径检查两次：先看拼出来的路径，再用 `realpath` 看真实位置。不要用 `startsWith`。
2. 参数用 `z.strictObject`。写错参数名会报错，模型能自己改正；`z.object` 会悄悄忽略。
3. 返回量在服务器里设上限，并告诉模型怎样取下一页。
4. 错误分两类：模型能改正的，说清下一步怎么做；意料之外的，只给编号，细节写进 stderr。
5. stdio 方式下，stdout 只留给协议。日志用 `console.error`，再把其他代码写到 stdout 的内容改道 stderr。
6. 只读工具标上 `readOnlyHint: true`。这只是提示，真正的限制要写在代码里。

**可复制的例子**

```ts
// 1. 路径：两次都要通过
function isInside(root: string, target: string) {
  const path = relative(root, target)
  return path !== '' && path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path)
}
const wanted = resolve(root, input) // root 本身要先经过 realpath
if (!isInside(root, wanted)) return undefined
const real = await realpath(wanted) // 文件不存在时会抛错，要捕获
if (!isInside(root, real)) return undefined

// 4. 错误：只有 ToolError 的文字会给模型看
catch (error) {
  if (error instanceof ToolError) return fail(error.message)
  const ref = randomUUID().slice(0, 8)
  console.error(`[${ref}]`, error)
  return fail(`Internal error (ref ${ref}). Do not retry; tell the user to check the server log.`)
}
```

完整代码见 [`docs.ts`](../../experiments/ai-apps/2026-12-29-mcp-server-boundaries/src/docs.ts)、[`server.ts`](../../experiments/ai-apps/2026-12-29-mcp-server-boundaries/src/server.ts)、[`tool-result.ts`](../../experiments/ai-apps/2026-12-29-mcp-server-boundaries/src/tool-result.ts) 和 [`serve.ts`](../../experiments/ai-apps/2026-12-29-mcp-server-boundaries/src/serve.ts)。

**让 AI 审查时用的提示词**

```text
检查这个 MCP 服务器的每个工具，逐个列出：参数会不会变成路径、SQL 或命令，
边界在哪里检查；写错参数名会怎样；最多返回多少字符；抛出的异常原文会不会交给模型；
有没有代码会写 stdout。有缺口的，先启动真实进程写一个失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-29-mcp-server-boundaries/README.md)中 17 项测试全部通过，用的是真实进程和官方客户端。反例读到了目录外的内容；写错一个参数名，就一次返回了 40 多万个字符；往 stdout 写半行，调用一直等到超时。没有接入模型，也没有在 Claude Code 里试；提示词的效果尚未实测。

**不适用**：放到网上给多人使用的服务器，还需要登录、按用户检查权限和限流，这个例子都没有。会修改数据的工具还要防止重复执行，见 [LangGraph：批准后只执行一次](langgraph-human-approval.md)。如果不可信的人能改动文档目录，两次检查之后仍可能被换掉文件，要靠系统权限或容器隔离。

**来源**：[SDK 文档：工具](https://ts.sdk.modelcontextprotocol.io/v2/servers/tools)、[错误](https://ts.sdk.modelcontextprotocol.io/v2/servers/errors)、[stdio](https://ts.sdk.modelcontextprotocol.io/v2/serving/stdio)，[MCP 规范：工具](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)、[stdio](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio)

**最后验证**：2026-12-29，@modelcontextprotocol/server 2.6.0，zod 4.6.7，Node.js 22.23.1
