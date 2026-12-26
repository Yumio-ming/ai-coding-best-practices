import { ToolInvocationError, toolErrorMiddleware, toolRetryMiddleware } from 'langchain'
import { ModelFixableError, TransientError, type Deps } from './deps.ts'

/** 把错误翻译成模型能用的一句话。原始信息只进日志。 */
export function explain(error: unknown, toolName: string, report: Deps['report']): string {
  // 参数格式不对：只给校验结果。默认的消息带着调用栈和服务器路径。
  if (ToolInvocationError.isInstance(error)) return `参数不符合要求，请改正后再调用。${error.toolError.message}`
  if (error instanceof ModelFixableError) return error.message
  report(error, toolName)
  if (error instanceof TransientError) {
    return `${toolName} 暂时不可用，已自动重试过，操作结果未知。不要再调用它，也不要说已经成功，请告诉用户稍后再试。`
  }
  return `${toolName} 内部出错，操作结果未知。不要再调用它，也不要说已经成功，请告诉用户需要人工处理。`
}

/** 顺序有意义：前面的在外层。先重试，仍然失败才翻译。 */
export const toolErrors = (report: Deps['report'], retryDelayMs = 500) => [
  toolErrorMiddleware({ onError: (error, request) => explain(error, request.toolCall.name, report) }),
  toolRetryMiddleware({
    maxRetries: 2,
    retryOn: [TransientError], // 默认几乎什么都重试，包括参数错误
    onFailure: 'error', // 交给外层翻译
    initialDelayMs: retryDelayMs,
  }),
]
