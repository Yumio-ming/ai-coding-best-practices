import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ChatMessage } from './messages.ts'
import { splitBlocks } from './split-blocks.ts'

const plugins = [remarkGfm]

export const MarkdownBlock = memo(function MarkdownBlock({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={plugins}>{text}</ReactMarkdown>
})

type MessageProps = { message: ChatMessage; onCopy: (id: string) => void }

const Message = memo(function Message({ message, onCopy }: MessageProps) {
  return (
    <article>
      {/* 回答只会往后加，前面的块不会移动，所以可以用序号当 key。 */}
      {splitBlocks(message.text).map((block, index) => (
        <MarkdownBlock key={index} text={block} />
      ))}
      <button onClick={() => onCopy(message.id)}>复制</button>
    </article>
  )
})

export type MessageListProps = { messages: readonly ChatMessage[]; onCopy: (id: string) => void }

/** onCopy 的引用要稳定：接收 id，由消息自己传入。 */
export function MessageList({ messages, onCopy }: MessageListProps) {
  return messages.map((message) => <Message key={message.id} message={message} onCopy={onCopy} />)
}
