import { expect, test } from 'vitest'
import { MarkdownBlock, MessageList } from '../src/message-list.tsx'
import type { ChatMessage } from '../src/messages.ts'
import { splitBlocks } from '../src/split-blocks.ts'
import { mount } from './setup.tsx'

const message = (text: string): ChatMessage[] => [{ id: 'a', role: 'assistant', text }]

test('代码块里的空行不会把代码块切开', () => {
  expect(splitBlocks('前文\n\n```ts\nconst a = 1\n\nconst b = 2\n```\n')).toHaveLength(2)
})

test('没写完的代码块仍是一块', () => {
  expect(splitBlocks('前文\n\n```ts\nconst a = 1\n\nconst b')).toHaveLength(2)
})

const link = '见[文档][1]。\n\n[1]: https://example.com/docs\n'
const footnote = '结论[^1]。\n\n[^1]: 这里是 说明 文字\n'

test('引用式链接和脚注仍然有效', async () => {
  const a = await mount(MessageList, message(link))
  expect(a.container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/docs')
  const b = await mount(MessageList, message(footnote))
  expect(b.container.querySelector('sup a')).not.toBeNull()
})

test('反例：按空行硬切，引用式链接失效', async () => {
  const { container } = await mount(
    () => link.split('\n\n').map((block, index) => <MarkdownBlock key={index} text={block} />),
    [],
  )
  expect(container.querySelector('a')).toBeNull()
  expect(container.textContent).toContain('[文档][1]')
})

test('原始 HTML 不会变成元素', async () => {
  const { container } = await mount(MessageList, message('<img src=x onerror="alert(1)">'))
  expect(container.querySelector('img')).toBeNull()
})
