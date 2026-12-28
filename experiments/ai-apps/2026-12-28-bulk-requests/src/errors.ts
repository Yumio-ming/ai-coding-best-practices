import Anthropic from '@anthropic-ai/sdk'

// 只看这一条有问题，还是换哪一条都会失败？后者要让整批停下。
export function stopsEverything(error: unknown): boolean {
  if (!(error instanceof Anthropic.APIError)) return false
  if (error.errorCode === 'enforced_spend_limit_reached') return true
  // 自己设的支出上限返回 400，没有专门的错误码，文档只给了消息开头。
  if (error.status === 400) return /^You have reached your specified /.test(error.apiMessage ?? '')
  // 密钥、账单、权限、模型名
  return [401, 402, 403, 404].includes(error.status ?? 0)
}
