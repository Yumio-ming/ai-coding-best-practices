// 演示页：/?variant=naive | inline | memo | blocks | recommended
import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MessageList } from './message-list.tsx'
import { appendText } from './messages.ts'
import { InlineCallbackList, MemoOnlyList, NaiveList } from './pitfalls.tsx'
import { answer, chunks, conversation } from './sample.ts'
import { createTextBatcher } from './text-batcher.ts'

const lists = { naive: NaiveList, inline: InlineCallbackList, memo: MemoOnlyList, blocks: MessageList, recommended: MessageList }
const variant = (new URLSearchParams(location.search).get('variant') ?? 'recommended') as keyof typeof lists
const List = lists[variant]
const parts = chunks(answer(15), 12)

function App() {
  const [messages, setMessages] = useState(() => conversation(10))
  const onCopy = useCallback((id: string) => console.log('copy', id), [])

  useEffect(() => {
    const append = (text: string) => setMessages((current) => appendText(current, 'live', text))
    const batcher = createTextBatcher(append)
    const push = variant === 'recommended' ? batcher.push : append
    let index = 0
    const timer = setInterval(() => {
      const part = parts[index++]
      if (part !== undefined) return push(part)
      clearInterval(timer)
      batcher.flush()
      document.body.dataset.done = 'true'
    }, 10)
    return () => clearInterval(timer)
  }, [])

  return <List messages={messages} onCopy={onCopy} />
}

createRoot(document.getElementById('root')!).render(<App />)
