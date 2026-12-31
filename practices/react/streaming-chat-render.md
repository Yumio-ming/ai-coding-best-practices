# 流式聊天界面：只重画变化的部分

**解决什么问题**：AI 的回答一段段显示时，每来一段，页面就把整个对话的 Markdown 重新解析一遍。对话越长越卡，最后文字显示得比模型生成得还慢。

**做法**

1. 每条消息拆成独立组件，用 `memo` 包起来。不要直接在 `map` 里写消息内容。
2. 更新时只替换正在写的那条消息，其他消息保持原来的对象。不要直接修改消息对象，否则 `memo` 会跳过更新，页面停在旧内容。
3. 传给消息组件的函数要稳定：让它接收消息 id，不要写 `onCopy={() => copy(message.id)}`。
4. 正在写的回答再按 Markdown 块切开，每块单独 `memo`，写完的段落就不再解析。用 Markdown 解析器来切，不要按空行切。
5. 有链接定义（`[1]: https://…`）或脚注时不切，整段渲染，否则链接会失效。
6. 把 50 毫秒内收到的文字合成一次更新。流结束、出错或用户点停止时，立刻交出剩余文字。

先做 1 到 3，改动小、收益最大。回答很长时再做 4 到 6。

**可复制的例子**

```tsx
const plugins = [remarkGfm] // 放在组件外，保持稳定

const MarkdownBlock = memo(function MarkdownBlock({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={plugins}>{text}</ReactMarkdown>
})

const Message = memo(function Message({ message, onCopy }: MessageProps) {
  return (
    <article>
      {splitBlocks(message.text).map((block, index) => (
        <MarkdownBlock key={index} text={block} />
      ))}
      <button onClick={() => onCopy(message.id)}>复制</button>
    </article>
  )
})

// 只替换变化的那一条
const appendText = (messages: readonly ChatMessage[], id: string, text: string) =>
  messages.map((m) => (m.id === id ? { ...m, text: m.text + text } : m))
```

```ts
import { lexer } from 'marked'

export function splitBlocks(text: string): string[] {
  const tokens = lexer(text)
  const hasFootnote = /^ {0,3}\[\^[^\]]+\]:/m.test(text)
  if (Object.keys(tokens.links).length > 0 || hasFootnote) return [text]
  return tokens.filter((token) => token.type !== 'space').map((token) => token.raw)
}
```

合并更新的代码见 [`text-batcher.ts`](../../experiments/react/2026-12-31-streaming-chat-render/src/text-batcher.ts)。

**让 AI 审查时用的提示词**

```text
检查这个流式聊天界面。每收到一段文字：
1. 哪些组件会重新渲染？旧消息的 Markdown 会重新解析吗？
2. 传给 memo 组件的每个属性，引用是否稳定？
3. 有没有直接修改 state 里的对象？
先写一个统计 Markdown 解析次数的测试，用数字证明，再修改。
```

**实测结果**：[可运行的例子](../../experiments/react/2026-12-31-streaming-chat-render/README.md)有 16 项测试，在不开和开启 React Compiler 时各跑一遍，全部通过。真实 Edge 里，10 条旧消息加一条新回答，脚本时间从 9.3 秒降到 0.4 秒，其中第 1 到 3 步就降到了 1.7 秒。回答用定时器模拟，没有调用模型；提示词的效果尚未实测。

**不适用**

- 对话很短、感觉不到卡：不用做。
- 已开启 React Compiler：不用再为稳定函数操心，但消息仍要拆成组件，第 2 步仍要遵守。
- 单个很长的代码块或列表算一块，仍会反复解析。
- 有几百条消息、首次打开就慢：要用虚拟列表，这里的做法只管更新。
- 不想自己维护切块，可以看看 [Streamdown](https://github.com/vercel/streamdown)，它自带按块缓存；AI SDK 的 `useChat` 也有 `throttle` 选项。两者在这里都未验证。

**来源**：[React memo](https://react.dev/reference/react/memo)、[React Compiler](https://react.dev/learn/react-compiler/introduction)、[AI SDK：带缓存的 Markdown 聊天](https://ai-sdk.dev/cookbook/next/markdown-chatbot-with-memoization)、[AI SDK：限制更新频率](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot)

**最后验证**：2026-12-31，React 19.3.1、react-markdown 10.1.0、marked 18.4.5、babel-plugin-react-compiler 1.0.0
