# Server Action：校验格式之后，还要校验归属

**解决什么问题**：Server Action 是公开的 POST 入口。只检查登录和参数格式时，登录用户把 `itemId` 换成别人的，就能改别人的数据。这种代码看起来很完整，审查 AI 写的代码时容易放过。

**做法**

1. 身份只从会话取，不接受客户端传来的 `userId`。
2. 用 schema 校验输入，只取需要的字段。
3. 把归属条件写进更新语句，不要先查后改。
4. “不存在”和“无权限”返回同一条消息，避免泄露 id 是否存在。
5. 用真实 HTTP 请求测试越权，并确认数据没有变化，不只看返回的消息。

**可复制的例子**

```ts
const userId = await getUserId()
if (!userId) return { status: 'error', message: '请先登录' }

const input = Input.safeParse({ itemId: formData.get('itemId') })
if (!input.success) return { status: 'error', message: '参数不正确' }

// UPDATE items SET completed = true WHERE id = ? AND owner_id = ?
const updated = await completeOwnedItem(input.data.itemId, userId)
if (!updated) return { status: 'error', message: '任务不存在' }
```

**让 AI 审查时用的提示词**

```text
检查所有 Server Action 和 Route Handler。对每个入口列出：
身份从哪里来、哪些参数由客户端控制、归属条件写在哪一行。
缺少归属条件的，写一个用户 A 操作用户 B 数据的失败测试，先证明漏洞存在，再修复。
```

**实测结果**：[可运行的例子](../../experiments/security/2026-12-24-server-action-auth/README.md)中 5 项测试全部通过。反例被越权修改，推荐写法拒绝了同样的请求。提示词的效果尚未实测。

**不适用**：公开数据或没有归属关系的操作。团队共享、管理员等场景要把条件换成对应的权限规则。

**来源**：[Next.js：Server Actions 安全](https://nextjs.org/docs/app/guides/server-actions#security)

**最后验证**：2026-12-24，Next.js 16.5.3
