# 结构化输出的停止原因：复现与处理

环境：Windows 11，Node.js 22.23.1，TypeScript 7.1.2，@anthropic-ai/sdk 1.25.0，Zod 4.6.7，2026-12-25。

## 运行

在仓库根目录运行：

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p structured-output-stop-reason
```

不需要 API 密钥。测试用真实 SDK 向本地假服务发 HTTP 请求，**模型的回复是构造的，没有调用真实的 Claude API**。

## 结果：9 项全部通过

| 模拟的回复 | 推荐写法 | 反例 |
|---|---|---|
| `schema_enforcement_failed`，`priority` 为 `critical` | 丢弃并重发一次 | **`as` 写法把 `critical` 当成合法数据返回** |
| 连续两次 `schema_enforcement_failed` | 转人工，共 2 次请求 | 未测 |
| `max_tokens`，JSON 被截断 | 额度从 4096 翻倍到 8192 后重试 | **`parse()` 抛通用错误，看不出是截断** |
| `refusal` | 返回拒绝类别，不重试 | 未测 |
| SDK 还不认识的停止原因 | 转人工 | 未测 |
| `end_turn`，但内容不符合 schema | 由 Zod 拦下，转人工 | 未测 |
| `end_turn`，内容正确 | 返回数据，共 1 次请求 | 未测 |

另外手动对比了编译结果：从 `src/policy.ts` 删掉 `schema_enforcement_failed` 那一行后，用 SDK 1.23.0 能通过类型检查，用 1.25.0 则报错：

```text
error TS2741: Property 'schema_enforcement_failed' is missing in type ...
```

## 从哪里读起

1. `src/policy.ts`：每种停止原因怎么处理
2. `src/extract.ts`：先看停止原因，再解析，最多两次请求
3. `src/naive.ts`：两个反例
4. `test/fake-api.ts`：不花钱也能测到罕见的回复
