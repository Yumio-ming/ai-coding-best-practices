// 反例，不要照抄。
import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { MessageListProps } from './message-list.tsx'
import type { ChatMessage } from './messages.ts'

const plugins = [remarkGfm]

/** 反例 1：每来一段文字，所有历史消息都重新解析。 */
export function NaiveList({ messages, onCopy }: MessageListProps) {
  return messages.map((message) => (
    <article key={message.id}>
      <ReactMarkdown remarkPlugins={plugins}>{message.text}</ReactMarkdown>
      <button onClick={() => onCopy(message.id)}>复制</button>
    </article>
  ))
}

const WholeMessage = memo(function WholeMessage({ message, onCopy }: { message: ChatMessage; onCopy: () => void }) {
  return (
    <article>
      <ReactMarkdown remarkPlugins={plugins}>{message.text}</ReactMarkdown>
      <button onClick={onCopy}>复制</button>
    </article>
  )
})

/** 反例 2：加了 memo，但每次都传新函数，memo 等于没加。 */
export function InlineCallbackList({ messages, onCopy }: MessageListProps) {
  return messages.map((message) => (
    <WholeMessage key={message.id} message={message} onCopy={() => onCopy(message.id)} />
  ))
}

const noop = () => {}

/** 反例 3：历史不再重画，但正在写的回答每次都从头解析，越长越慢。 */
export function MemoOnlyList({ messages }: MessageListProps) {
  return messages.map((message) => <WholeMessage key={message.id} message={message} onCopy={noop} />)
}

/** 反例 4：直接改原来的对象。引用没变，memo 会跳过更新。 */
export function appendTextByMutation(messages: readonly ChatMessage[], id: string, text: string): ChatMessage[] {
  const message = messages.find((item) => item.id === id) as { text: string } | undefined
  if (message) message.text += text
  return [...messages]
}
