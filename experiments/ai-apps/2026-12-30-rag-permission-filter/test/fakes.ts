import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { fakeModel } from '@langchain/core/testing'
import { AIMessage } from 'langchain'
import { schema } from '../src/schema.ts'

/** 假的向量：第一维是“和薪资有多相关”，其余维度用来区分不同片段。真实向量来自 embedding 模型。 */
export function vectorAt(closeness: number, seed = 0) {
  const rest = Array.from({ length: 7 }, (_, i) => Math.sin(seed * (i + 1) * 12.9898 + i))
  const length = Math.hypot(...rest) || 1
  const side = Math.sqrt(1 - closeness ** 2)
  return [closeness, ...rest.map((x) => (x / length) * side)]
}

export const salaryQuestion = vectorAt(1)
export const embed = async () => salaryQuestion

/**
 * HR 有 200 篇文档、共 1000 个和薪资高度相关的片段，只有 hr 组能看。
 * 员工手册的 5 个片段相关度低一些，全员可看。lin 是普通员工，hana 在 HR。
 */
export async function openDb() {
  const db = await PGlite.create({ extensions: { vector } })
  await db.exec(schema)
  await db.exec(`
    insert into documents select 'payroll-' || i, '薪资明细 ' || i from generate_series(0, 199) i;
    insert into documents values ('handbook', '员工手册');
    insert into document_access select id, case id when 'handbook' then 'staff' else 'hr' end from documents;
    insert into group_members values ('lin', 'staff'), ('hana', 'staff'), ('hana', 'hr');
  `)
  const rows = [
    ...Array.from({ length: 1000 }, (_, i) => [`payroll-${i % 200}`, `p${i}`, `员工 ${i} 的月薪`, vectorAt(0.95, i + 1)]),
    ...Array.from({ length: 5 }, (_, i) => ['handbook', `h${i}`, `调薪规则第 ${i + 1} 条`, vectorAt(0.6 - i * 0.05, i + 1)]),
  ].map(([docId, id, body, embedding]) => ({ docId, id, body, embedding: JSON.stringify(embedding) }))
  await db.query(
    `insert into chunks (id, doc_id, body, embedding)
     select r.id, r."docId", r.body, r.embedding::vector
     from json_to_recordset($1::json) as r(id text, "docId" text, body text, embedding text)`,
    [JSON.stringify(rows)],
  )
  await db.exec('analyze')
  return db
}

/** 模型先调用 search_docs，再给出回答。 */
export function searching(args: Record<string, unknown>) {
  return fakeModel()
    .respond(new AIMessage({ content: '', tool_calls: [{ name: 'search_docs', args, id: 'call-1' }] }))
    .respond(new AIMessage('答完了'))
}
