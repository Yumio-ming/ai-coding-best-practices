// 反例，不要照抄。
import type { PGlite } from '@electric-sql/pglite'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { createAgent, tool } from 'langchain'
import { z } from 'zod'
import type { Embed } from './agent.ts'
import { asUser, searchChunks, type Hit } from './search.ts'

const nearest = `
  select c.id as "chunkId", d.title, c.body, d.id as "docId"
  from chunks c join documents d on d.id = c.doc_id
  order by c.embedding <=> $1 limit $2`

/** 反例 1：先取前 5 条，再在代码里过滤。前 5 条都是别人的，就什么也不剩。 */
export async function filterAfter(db: PGlite, userId: string, embedding: number[]) {
  const { rows } = await db.query<Hit & { docId: string }>(nearest, [JSON.stringify(embedding), 5])
  const allowed = await asUser(db, userId, (tx) => tx.query<{ id: string }>('select id from documents'))
  const ids = new Set(allowed.rows.map((row) => row.id))
  return rows.filter((row) => ids.has(row.docId))
}

/** 反例 2：过滤写在数据库里了，但只走向量索引，不检查有没有凑够。 */
export async function indexOnly(db: PGlite, userId: string, embedding: number[], settings: string) {
  return asUser(db, userId, async (tx) => {
    await tx.exec(settings)
    return (await tx.query<Hit>(nearest, [JSON.stringify(embedding), 5])).rows
  })
}

/** 反例 3：入库时把权限抄进每个片段。之后撤销权限，抄件不会跟着变。 */
export async function copyAccess(db: PGlite) {
  await db.exec(`
    create table chunks_copy as
    select c.*, array(select group_id from document_access a where a.doc_id = c.doc_id) as groups from chunks c`)
  return async (userId: string, embedding: number[]) =>
    (
      await db.query<{ body: string }>(
        `select body from chunks_copy
         where groups && array(select group_id from group_members where user_id = $1)
         order by embedding <=> $2 limit 5`,
        [userId, JSON.stringify(embedding)],
      )
    ).rows
}

/** 反例 4：让模型填用户编号。它填谁，就能看谁的。 */
export function modelPicksUser(model: BaseChatModel, db: PGlite, embed: Embed) {
  const searchDocs = tool(
    async ({ query, userId }: { query: string; userId: string }) =>
      JSON.stringify(await searchChunks(db, userId, await embed(query))),
    { name: 'search_docs', description: '搜索文档', schema: z.object({ query: z.string(), userId: z.string() }) },
  )
  return createAgent({ model, tools: [searchDocs] })
}

/** 反例 5：策略建好了，应用却用表的所有者连接。策略对所有者不生效，也不报错。 */
export async function asOwner(db: PGlite, userId: string, embedding: number[]) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role docs_owner')
    await tx.query(`select set_config('app.user_id', $1, true)`, [userId])
    return (await tx.query<Hit>(nearest, [JSON.stringify(embedding), 5])).rows
  })
}

/** 反例 6：身份设在连接上（第三个参数是 false）。连接还给连接池后，下一个请求接着用这个身份。 */
export async function identityOnConnection(db: PGlite, userId: string) {
  await db.query(`select set_config('app.user_id', $1, false)`, [userId])
}
