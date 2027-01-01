import type Anthropic from '@anthropic-ai/sdk'

export const MODEL = 'claude-opus-5-6'
const CACHE = { type: 'ephemeral' } as const // 默认保留 5 分钟，每次命中都会重新计时

export type Shared = { handbook: string; tools: Anthropic.Tool[] }

// 所有用户、所有对话都相同的部分。时间、用户名、请求 ID 一律不放这里。
function sharedPrefix({ handbook, tools }: Shared) {
  return {
    model: MODEL,
    max_tokens: 16_000,
    output_config: { effort: 'medium' }, // 中途改 effort 也会让对话缓存失效，所以固定写明
    // 工具排在提示词最前面，顺序一变全部失效。按名称排序，不依赖数据库或插件的返回顺序。
    tools: tools.toSorted((a, b) => (a.name < b.name ? -1 : 1)),
    // 断点 1：公共部分的末尾。工具和手册一起缓存，换了对话也能命中。
    system: [{ type: 'text', text: handbook, cache_control: CACHE }],
  } satisfies Partial<Anthropic.MessageCreateParams>
}

// 多轮对话。断点 2：顶层 cache_control 自动落在最后一块，并随对话往后移。
export function chatRequest(shared: Shared, messages: Anthropic.MessageParam[]) {
  return { ...sharedPrefix(shared), cache_control: CACHE, messages } satisfies Anthropic.MessageCreateParams
}

// 一次性提问：问题不会再出现，只缓存公共部分，不为问题付写入费。
export function oneShotRequest(shared: Shared, question: string) {
  return {
    ...sharedPrefix(shared),
    messages: [{ role: 'user', content: question }],
  } satisfies Anthropic.MessageCreateParams
}
