export type ChatMessage = Readonly<{ id: string; role: 'user' | 'assistant'; text: string }>

/** 只替换变化的那一条；其他消息保持原来的引用，memo 才能跳过它们。 */
export function appendText(messages: readonly ChatMessage[], id: string, text: string): ChatMessage[] {
  return messages.map((message) => (message.id === id ? { ...message, text: message.text + text } : message))
}
