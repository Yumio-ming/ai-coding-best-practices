# 提示词缓存：前缀保持不变，公共部分单独标记

**解决什么问题**：多轮对话每次都要重发手册、工具和全部历史。开了缓存，重复的部分会便宜很多；但只要前面有一处变了，后面就全部失效，而且不报错，只是账单变高。

**做法**

1. 按“工具 → system → 消息”的顺序，把不变的放前面。时间、用户名、请求 ID 不写进 system，放进这一轮的用户消息。
2. 在 system 末尾放一个断点，缓存工具和手册。多轮对话再加顶层 `cache_control`，让第二个断点随对话后移。
3. 一次性提问只用第一个断点，不要只开自动缓存：它会落在每次都不同的问题上。
4. 工具按名称排序，对话中途不换模型、不改工具和 effort。
5. 历史只追加，不改旧消息，也不每轮删掉最早的几条。旧消息里的时间原样重发，不重新计算。
6. 同时问多个问题时，先发一条，等它开始回复，再发其余的。
7. 在测试里比较相邻两次请求，上线后监控命中率。

**可复制的例子**

```ts
const CACHE = { type: 'ephemeral' } as const

await client.messages.create({
  model: 'claude-opus-5-6',
  max_tokens: 16_000,
  output_config: { effort: 'medium' },
  tools: tools.toSorted((a, b) => (a.name < b.name ? -1 : 1)),
  system: [{ type: 'text', text: handbook, cache_control: CACHE }], // 断点 1：公共部分
  cache_control: CACHE, // 断点 2：自动跟着对话走；一次性提问去掉这行
  messages: [
    ...history, // 原样重发，包括 thinking 块
    { role: 'user', content: [
      { type: 'text', text: `<context>${JSON.stringify({ now, userName })}</context>` },
      { type: 'text', text: question },
    ] },
  ],
})

// 完整输入是三项之和，只看 input_tokens 会误以为输入很少
const { input_tokens, cache_creation_input_tokens, cache_read_input_tokens } = reply.usage
```

完整代码见 [`request.ts`](../../experiments/ai-apps/2027-01-01-prompt-caching/src/request.ts) 和 [`chat.ts`](../../experiments/ai-apps/2027-01-01-prompt-caching/src/chat.ts)。检查请求哪里变了，用 [`divergence.ts`](../../experiments/ai-apps/2027-01-01-prompt-caching/src/divergence.ts)。

**让 AI 审查时用的提示词**

```text
找出所有调用 Claude 的代码，按“工具 → system → 消息”的顺序列出每段内容，
标明它是固定不变、每个用户不同，还是每次请求都不同。指出排在断点之前、却会变化的内容，
以及会修改或删除旧消息的代码。先写一个测试：连续发两轮，断言上一次请求是下一次的前缀，
再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2027-01-01-prompt-caching/README.md)中 15 项测试全部通过。10 轮对话的输入费用是不用缓存时的 18%；把时间写进 system 后一次都没命中，反而是 125%。这是本地假服务按官方规则和价格算出的结果，token 数为估算，没有调用真实 API；提示词的效果尚未实测。

**不适用**：每次开头都不同、内容只用一次，或者短于最低长度（Opus 5.6 为 512 token，旧模型最高 4096）。两次请求经常间隔 5 到 60 分钟的，考虑 1 小时缓存：写入价从 1.25 倍变为 2 倍。

**来源**：[提示词缓存](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)、[缓存诊断](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics)

**最后验证**：2027-01-01，@anthropic-ai/sdk 1.25.0，Node.js 22.23.1
