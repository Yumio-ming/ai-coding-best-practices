# LangGraph：工具出错怎么告诉模型，循环到哪里停

**解决什么问题**：工具报错时，默认做法会把内部地址、密码等原始信息交给模型；写操作超时后，自动重试和模型再次调用会重复建单；模型反复调用工具时，费用没有明确的上限。

**做法**

1. 先把错误分成四类，分别处理：

| 错误 | 自动重试 | 告诉模型什么 |
|---|---|---|
| 暂时性故障（超时、限流、5xx） | 是，最多 2 次 | 暂时不可用，结果未知，不要再调用 |
| 参数格式不对 | 否 | 校验结果 |
| 参数合法但内容不对（订单不存在） | 否 | 哪里不对、下一步做什么 |
| 意外错误 | 否 | 内部出错，需要人工处理；细节只进日志 |

2. 重试放内层，翻译放外层：`toolErrorMiddleware` 写在 `toolRetryMiddleware` 前面，后者设 `onFailure: 'error'`。
3. 明确写 `retryOn`。默认几乎什么都重试，包括参数错误。
4. 写操作的幂等键用业务编号，例如 `ticket:${requestId}:${orderId}`，不用 `tool_call_id`。没有幂等键的写操作，不要自动重试。
5. 客户编号、请求编号放在 `context` 里由服务端填写，不做成工具参数。
6. 模型调用次数和工具调用次数分别设上限，计数在每次提问的**开头**清零。
7. 停下的原因写进状态，调用方据此判断，不要去匹配最后一句话。
8. `recursionLimit` 只当保险，并按上限换算，否则它可能先触发。

**可复制的例子**

```ts
middleware: [
  budget({ maxModelCalls: 8, maxToolCalls: 12 }), // 自己写的，见例子里的 src/budget.ts
  toolErrorMiddleware({ onError: (error, request) => explain(error, request.toolCall.name, report) }),
  toolRetryMiddleware({ maxRetries: 2, retryOn: [TransientError], onFailure: 'error' }),
]

function explain(error, toolName, report) {
  if (ToolInvocationError.isInstance(error)) return `参数不符合要求，请改正后再调用。${error.toolError.message}`
  if (error instanceof ModelFixableError) return error.message
  report(error, toolName) // 原始信息只进日志
  // ……暂时性故障和意外错误，各返回一句不含细节的话
}
```

**让 AI 审查时用的提示词**

```text
检查这个 agent 的每个工具：
1. 它会抛出哪些错误？每一种最后变成什么文字交给模型？有没有内部地址、密钥、调用栈？
2. 哪些错误会自动重试？写操作成功但响应丢失时，重试一次、模型再调一次，各会发生什么？
3. 幂等键从哪里来？模型重新调用时会不会变？
4. 模型一直调用工具，或一次要求 20 个调用，在哪一行停下？停下后同一会话还能继续吗？
每个问题先写一个失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-26-langgraph-tool-errors/README.md)中 13 项测试全部通过，四个反例都能复现。工单服务前三次响应丢失、模型又换了说法再调一次，最后仍只有一张工单。模型和外部服务是假实现；真实模型是否听从这些提示、审查提示词的效果，都尚未实测。

**不适用**：只有只读工具、不保存会话的小工具，用官方的 `modelCallLimitMiddleware` 就够了。例子里的幂等键规定“一次提问中，每个订单最多一张工单”，业务允许多张时要换规则。

**来源**：[Tools](https://docs.langchain.com/oss/javascript/langchain/tools)、[内置中间件](https://docs.langchain.com/oss/javascript/langchain/middleware/built-in)、[Graph API](https://docs.langchain.com/oss/javascript/langgraph/graph-api)、[langchainjs #11241](https://github.com/langchain-ai/langchainjs/issues/11241)

**最后验证**：2026-12-26，langchain 1.6.14，@langchain/langgraph 1.8.2
