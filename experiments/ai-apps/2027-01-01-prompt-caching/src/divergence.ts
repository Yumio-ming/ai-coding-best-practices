import type Anthropic from '@anthropic-ai/sdk'

type Request = Anthropic.MessageCreateParams

// 按模型看到的顺序摊平：工具 → system → 消息。cache_control 只是标记，不算内容。
// 故意不排序键名：键的顺序变了，缓存同样会失效。
function flatten(request: Request) {
  const parts: { path: string; json: string }[] = []
  const add = (path: string, value: unknown) =>
    parts.push({ path, json: JSON.stringify(value, (key, v) => (key === 'cache_control' ? undefined : v)) ?? '' })
  const addContent = (path: string, content: unknown, role?: string) => {
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : (content as unknown[])
    blocks.forEach((block, i) => add(`${path}[${i}]`, { role, block }))
  }
  add('model', request.model)
  add('thinking', request.thinking)
  add('effort', request.output_config?.effort)
  add('tool_choice', request.tool_choice)
  request.tools?.forEach((tool, i) => add(`tools[${i}]`, tool))
  if (request.system) addContent('system', request.system)
  request.messages.forEach((m, i) => addContent(`messages[${i}].content`, m.content, m.role))
  return parts
}

// 上一次请求应该原样出现在下一次请求的开头。返回第一处不同的位置；没有则返回 null。
export function firstDivergence(previous: Request, next: Request): string | null {
  const after = flatten(next)
  for (const [i, before] of flatten(previous).entries()) {
    const now = after[i]
    if (now?.path !== before.path || now.json !== before.json) return now?.path ?? before.path
  }
  return null
}
