import { act, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, vi } from 'vitest'
import type { MessageListProps } from '../src/message-list.tsx'
import type { ChatMessage } from '../src/messages.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Root[] = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

export async function mount(List: ComponentType<MessageListProps>, initial: readonly ChatMessage[]) {
  const container = document.createElement('div')
  const root = createRoot(container)
  roots.push(root)
  const onCopy = vi.fn()
  const show = (messages: readonly ChatMessage[]) => act(() => root.render(<List messages={messages} onCopy={onCopy} />))
  await show(initial)
  return { container, show, onCopy }
}
