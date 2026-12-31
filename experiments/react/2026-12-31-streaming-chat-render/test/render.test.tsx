import type { ComponentType } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { MessageList, type MessageListProps } from '../src/message-list.tsx'
import { appendText } from '../src/messages.ts'
import { appendTextByMutation, InlineCallbackList, MemoOnlyList, NaiveList } from '../src/pitfalls.tsx'
import { answer, chunks, conversation } from '../src/sample.ts'
import { mount } from './setup.tsx'

declare const __COMPILER__: boolean

// 记录每次真正解析的文字；解析本身照常进行。
const parsed = vi.hoisted(() => [] as string[])
vi.mock('react-markdown', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-markdown')>()
  return {
    ...original,
    default: (props: { children: string }) => {
      parsed.push(props.children)
      return original.default(props)
    },
  }
})
beforeEach(() => void (parsed.length = 0))

const HISTORY = 3
const old = answer(4)

async function stream(List: ComponentType<MessageListProps>, sections = 4) {
  let messages = conversation(HISTORY)
  const view = await mount(List, messages)
  parsed.length = 0
  const parts = chunks(answer(sections), 40)
  for (const part of parts) {
    messages = appendText(messages, 'live', part)
    await view.show(messages)
  }
  return {
    ...view,
    updates: parts.length,
    historyParses: parsed.filter((text) => text === old).length,
    characters: parsed.filter((text) => text !== old).reduce((sum, text) => sum + text.length, 0),
  }
}

test('推荐写法：历史消息一次都不重新解析', async () => {
  // 用 5 节，正在写的回答不会和历史内容相同
  expect((await stream(MessageList, 5)).historyParses).toBe(0)
})

test('推荐写法：回答变长一倍，解析量也约为一倍', async () => {
  const short = await stream(MessageList, 5)
  const long = await stream(MessageList, 10)
  expect(long.characters / short.characters).toBeLessThan(2.3)
})

test('推荐写法：最后的页面和整段渲染一致', async () => {
  const blocks = await stream(MessageList, 5)
  const whole = await stream(NaiveList, 5)
  const clean = (html: string) => html.replace(/>\s+</g, '><')
  expect(clean(blocks.container.innerHTML)).toBe(clean(whole.container.innerHTML))
})

test('推荐写法：复制按钮拿到正确的消息', async () => {
  const { container, onCopy } = await stream(MessageList, 1)
  container.querySelectorAll('button')[2]!.click()
  expect(onCopy).toHaveBeenCalledWith('old-2')
})

test('反例：直接在 map 里写内容，每次更新都重新解析全部历史，编译器也救不了', async () => {
  const { historyParses, updates } = await stream(NaiveList, 5)
  expect(historyParses).toBe(updates * HISTORY)
})

test('反例：内联函数让 memo 失效；拆成组件后，编译器可以避免重新解析', async () => {
  const { historyParses, updates } = await stream(InlineCallbackList, 5)
  expect(historyParses).toBe(__COMPILER__ ? 0 : updates * HISTORY)
})

test('反例：只对整条消息用 memo，回答变长一倍，解析量约为四倍', async () => {
  const short = await stream(MemoOnlyList, 5)
  const long = await stream(MemoOnlyList, 10)
  expect(short.historyParses).toBe(0)
  expect(long.characters / short.characters).toBeGreaterThan(3.5)
})

test('反例：直接修改消息对象，页面停在旧内容', async () => {
  const messages = conversation(1)
  const { container, show } = await mount(MessageList, messages)
  await show(appendTextByMutation(messages, 'live', '新内容'))
  expect(messages.at(-1)!.text).toBe('新内容')
  expect(container.textContent).not.toContain('新内容')
})
