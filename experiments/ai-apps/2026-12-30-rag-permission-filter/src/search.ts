import type { PGlite, Transaction } from '@electric-sql/pglite'

export type Hit = { chunkId: string; title: string; body: string }

const columns = 'c.id as "chunkId", d.title, c.body'

/** 走向量索引，快，但索引不认识权限：先找最近的，再逐条检查，可能凑不够。 */
const viaIndex = `
  select ${columns} from chunks c join documents d on d.id = c.doc_id
  order by c.embedding <=> $1 limit $2`

/** 先取出全部有权看的片段，再精确排序。materialized 保证不走向量索引。 */
const exact = `
  with mine as materialized (
    select ${columns}, c.embedding from documents d join chunks c on c.doc_id = d.id
  )
  select "chunkId", title, body from mine order by embedding <=> $1 limit $2`

/** 在一个事务里以某个用户的身份读。第三个参数 true 表示事务结束就失效，不会留给连接池里的下一个请求。 */
export function asUser<T>(db: PGlite, userId: string, run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    // 生产环境直接用 app_reader 登录，就不需要这一行。
    await tx.exec('set local role app_reader')
    await tx.query(`select set_config('app.user_id', $1, true)`, [userId])
    return run(tx)
  })
}

/** SQL 里没有权限条件：由数据库策略统一执行，忘不掉。 */
export function searchChunks(db: PGlite, userId: string, embedding: number[], limit = 5): Promise<Hit[]> {
  const params = [JSON.stringify(embedding), limit]
  return asUser(db, userId, async (tx) => {
    const { rows } = await tx.query<Hit>(viaIndex, params)
    if (rows.length >= limit) return rows
    // 不够，可能是真的只有这么多，也可能是索引提前停了。精确查一次才知道。
    return (await tx.query<Hit>(exact, params)).rows
  })
}
