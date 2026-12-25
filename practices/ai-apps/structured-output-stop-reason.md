# 结构化输出：先看停止原因，再解析 JSON

**解决什么问题**：用了结构化输出，也不保证每次都拿到符合 schema 的 JSON。回复可能被截断、被拒绝；比 Claude 5.5 新的模型还可能返回新的停止原因 `schema_enforcement_failed`，表示输出不符合 schema。直接 `JSON.parse(text) as Ticket`，坏数据会悄悄进入业务。

**做法**

1. 只有 `stop_reason` 为 `end_turn` 时才解析，解析后仍用 Zod 校验。
2. 按原因处理：截断就加大 `max_tokens` 重试；`schema_enforcement_failed` 就丢弃输出、原样重发；拒绝不重试。
3. 限制总次数。仍失败就转人工或记录下来，不要丢掉。
4. 用 `satisfies Record<StopReason, …>` 写处理表，升级 SDK 后漏掉新值会编译失败。
5. 运行时也要兜底：服务端可能先返回 SDK 还不认识的值。
6. 需要按原因处理时用 `messages.create()`。`messages.parse()` 解析失败时抛出的错误不含 `stop_reason`。

**可复制的例子**

```ts
const POLICY = {
  end_turn: 'use',
  max_tokens: 'retry_larger',
  schema_enforcement_failed: 'retry',
  refusal: 'refused',
  tool_use: 'review',
  pause_turn: 'review',
  stop_sequence: 'review',
  model_context_window_exceeded: 'review',
} satisfies Record<Anthropic.StopReason, Action>

export function actionFor(reason: string | null): Action {
  return reason !== null && Object.hasOwn(POLICY, reason)
    ? POLICY[reason as Anthropic.StopReason]
    : 'review'
}
```

**让 AI 审查时用的提示词**

```text
找出所有解析模型输出的地方。对每一处列出：解析前是否检查了 stop_reason、
截断和拒绝分别怎么处理、重试上限是多少、数据是真的校验过还是只用了 as。
有缺口的，先用假服务写一个失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-25-structured-output-stop-reason/README.md)中 9 项测试全部通过，两个反例的问题都能复现。模型回复是构造的，没有调用真实 API；提示词的效果尚未实测。

**不适用**：带工具的请求要另外处理 `tool_use` 和 `pause_turn`，不能照搬这张表。服务端工具可能已经执行过，重发前要考虑副作用。流式输出和 Resumable Messages 也不在本例范围内。

**来源**：[结构化输出排错](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting)、[停止原因](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons)、[2026-12-21 更新说明](https://platform.claude.com/docs/en/release-notes/overview)

**最后验证**：2026-12-25，@anthropic-ai/sdk 1.25.0
