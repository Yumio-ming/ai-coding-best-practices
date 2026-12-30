# React 表单：失败时保住输入，重试时只存一次

**解决什么问题**：用户填了很久的表单，只因一个字段不合格就被全部清空；或者网络断了一下，整页变成错误页，重新填写后数据库里多出一条重复记录。

**做法**

1. 用 `onSubmit` 加 `startTransition` 调用 action，自己决定何时清空。用 `<form action>` 直接提交时，action 只要没有抛出错误，React 就会清空表单，返回校验错误也一样。
2. 同时保留 `action={submit}`。用户可能在 JavaScript 加载完之前就提交，少了它，表单内容会出现在网址里，而且没有保存。
3. 在 `useActionState` 里捕获错误，返回“没有收到结果”。不要写“保存失败”，因为服务器可能已经存好了。
4. 每次提交带一个编号，服务器对同一编号只存一次。重试时编号不变，存好后换新的。
5. 编号相同但内容变了，要告诉用户，不能悄悄丢掉修改。
6. 编号在每次请求时生成。页面如果是静态的，编号会在构建时写死，所有人共用一个。

禁用按钮只是给用户看的提示，不能代替第 4 条。

**可复制的例子**

```tsx
// app/page.tsx
await connection() // 保证每次请求都重新生成
return <TicketForm requestKey={crypto.randomUUID()} />

// app/ticket-form.tsx
const [state, submit, pending] = useActionState(
  async (previous: FormState, formData: FormData): Promise<FormState> => {
    try {
      const next = await createTicket(formData)
      if (next.result?.status === 'saved') form.current?.reset()
      return next
    } catch {
      return { requestKey: previous.requestKey, result: { status: 'unknown' } }
    }
  },
  { requestKey },
)

function handleSubmit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const formData = new FormData(event.currentTarget)
  startTransition(() => submit(formData))
}

<form ref={form} action={submit} onSubmit={handleSubmit}>
  <input type="hidden" name="requestKey" value={state.requestKey} />
```

数据库用唯一约束保证只存一次，不要先查再写：

```sql
-- 表上有 UNIQUE (user_id, request_key)
INSERT INTO tickets (user_id, request_key, title, details)
VALUES ($1, $2, $3, $4)
ON CONFLICT (user_id, request_key) DO NOTHING
RETURNING id;
-- 没有返回行：已经存过，按编号读出来，比较内容
```

**让 AI 审查时用的提示词**

```text
检查这个表单，逐条回答，并指出对应的代码：
1. 返回校验错误后，文本框、下拉框、复选框的内容还在吗？
2. 服务器已经保存、但响应丢了，用户看到什么？再点一次会存几条？
3. 页面的 JavaScript 还没加载完就提交，会发生什么？
每个问题先写一个会失败的浏览器测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/nextjs/2026-12-30-form-submit/README.md)在真实的 Edge 里跑，14 项测试全部通过。响应丢失后重试，推荐写法只有一条记录，反例有两条。例子用内存存数据，上面的 SQL 和提示词的效果尚未实测。

**不适用**：搜索、筛选这类只读表单不需要编号。必须在完全没有 JavaScript 时也能用的表单，不能用这种客户端包装。付款要用支付平台自己的幂等机制。

**来源**：[`<form>`](https://react.dev/reference/react-dom/components/form)、[useActionState](https://react.dev/reference/react/useActionState)、[Next.js 表单](https://nextjs.org/docs/app/guides/forms)、[PostgreSQL INSERT](https://www.postgresql.org/docs/current/sql-insert.html)

**最后验证**：2026-12-30，Next.js 16.5.3、React 19.3.1
