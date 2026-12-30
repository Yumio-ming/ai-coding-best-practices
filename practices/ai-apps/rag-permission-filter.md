# RAG 权限：在数据库里过滤，结果不够时再精确查一次

**解决什么问题**：公司文档做成 RAG 后，员工可能搜到无权看的内容；加上过滤后又可能走到另一头，明明有能看的文档，却回答“没有找到”。

**做法**

1. 权限规则只写一处：用 PostgreSQL 的行级安全策略（RLS）写在 `documents` 上，`chunks` 跟着它走。不要把权限抄进每个片段。
2. 应用用单独的只读账号连接，不能是表的所有者或超级用户，否则策略不生效。
3. 用户身份用 `set_config(..., true)` 设在事务里，事务结束就失效。
4. 向量索引返回的条数不够时，对有权看的片段再做一次精确查询。
5. 搜索工具的参数里不放用户编号。身份由服务端通过 LangChain 的 `context` 传入。
6. 没有结果时只说“没有找到”，不提“可能没有权限”。

**可复制的例子**

```sql
alter table documents enable row level security;
alter table chunks enable row level security;

create policy read_documents on documents for select to app_reader using (
  id in (
    select a.doc_id from document_access a join group_members m using (group_id)
    where m.user_id = current_setting('app.user_id', true)
  )
);
create policy read_chunks on chunks for select to app_reader
  using (doc_id in (select id from documents)); -- 同样受上面的策略限制
```

```ts
return db.transaction(async (tx) => {
  await tx.query(`select set_config('app.user_id', $1, true)`, [userId])
  const { rows } = await tx.query(viaIndex, [embedding, limit])
  if (rows.length >= limit) return rows
  return (await tx.query(exact, [embedding, limit])).rows // 用 materialized CTE 绕开向量索引
})
```

完整代码见 [`schema.ts`](../../experiments/ai-apps/2026-12-30-rag-permission-filter/src/schema.ts)、[`search.ts`](../../experiments/ai-apps/2026-12-30-rag-permission-filter/src/search.ts) 和 [`agent.ts`](../../experiments/ai-apps/2026-12-30-rag-permission-filter/src/agent.ts)。

**让 AI 审查时用的提示词**

```text
检查这个 RAG 的检索代码：权限在取前 N 条之前还是之后过滤；应用用哪个数据库账号，
它是不是表的所有者；用户身份从哪里来，模型能不能改；撤销权限后多久生效；
向量索引提前停下时会怎样。有缺口的，先写一个失败测试：
让无权看的片段比有权看的更相关，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-30-rag-permission-filter/README.md)中 19 项测试全部通过，用的是真实的 PostgreSQL 和 pgvector。先搜索再过滤，返回 0 条；过滤写在数据库里、但关闭了迭代扫描，也是 0 条；用表的所有者连接，薪资全部可见，也不报错。向量和模型是假的，只在 1005 个片段上测过，没有测大表的速度；提示词的效果尚未实测。

**不适用**：所有人看到的内容都一样时，不需要这些。片段很多、用户又只能看其中一小部分时，精确查询可能要扫全表，上线前要用真实数据看执行计划，必要时按租户分区。另外，这里只管检索：已经写进对话记录的片段，撤销权限后仍在记录里。

**来源**：[PostgreSQL：行级安全](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)、[pgvector：过滤](https://github.com/pgvector/pgvector#filtering)、[LangChain：工具的运行时 context](https://docs.langchain.com/oss/javascript/langchain/tools)

**最后验证**：2026-12-30，PGlite 0.6.4（PostgreSQL 19.0，pgvector 1.0.0），langchain 1.6.16，Node.js 22.23.1
