import type { ChatMessage } from './messages.ts'

const section = (n: number) => `## 第 ${n} 节

这一段介绍**第 ${n} 点**，包含 \`inline code\` 和[链接](https://example.com/${n})。

- 先确认输入
- 再检查结果

\`\`\`ts
const total${n} = items.reduce((sum, item) => sum + item.price, 0)
\`\`\`

| 名称 | 数量 |
|---|---|
| 苹果 | ${n} |

`

export const answer = (sections: number) => Array.from({ length: sections }, (_, i) => section(i + 1)).join('')

/** 若干条旧消息，加一条等待填写的回答。 */
export function conversation(historyLength: number): ChatMessage[] {
  const history = Array.from({ length: historyLength }, (_, i): ChatMessage => ({
    id: `old-${i}`,
    role: i % 2 ? 'assistant' : 'user',
    text: answer(4),
  }))
  return [...history, { id: 'live', role: 'assistant', text: '' }]
}

export function chunks(text: string, size: number): string[] {
  return Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, (i + 1) * size))
}
