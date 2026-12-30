import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { PGlite } from '@electric-sql/pglite'
import { asUser, searchChunks } from '../src/search.ts'
import { openDb, salaryQuestion } from './fakes.ts'

let db: PGlite
before(async () => {
  db = await openDb()
})
after(() => db.close())

const search = async (userId: string) => (await searchChunks(db, userId, salaryQuestion)).map((hit) => hit.chunkId)
const handbook = ['h0', 'h1', 'h2', 'h3', 'h4']

test('更相关的片段都没权限看时，仍能找到自己能看的，按相关度排序', async () => {
  assert.deepEqual(await search('lin'), handbook)
})

test('有权限的人能看到薪资片段', async () => {
  const ids = await search('hana')
  assert.equal(ids.length, 5)
  assert.ok(ids.every((id) => id.startsWith('p')))
})

test('没有身份或身份不存在，什么也看不到', async () => {
  assert.deepEqual(await search(''), [])
  assert.deepEqual(await search('nobody'), [])
})

test('标题同样受限：标题本身也可能泄密', async () => {
  const { rows } = await asUser(db, 'lin', (tx) => tx.query('select title from documents'))
  assert.deepEqual(rows, [{ title: '员工手册' }])
})

for (const setting of ['hnsw.iterative_scan = off', 'hnsw.max_scan_tuples = 100']) {
  test(`索引提前停下（${setting}）时，精确查询补齐结果`, async (t) => {
    await db.exec(`set ${setting}`)
    t.after(() => db.exec('reset all'))
    assert.deepEqual(await search('lin'), handbook)
  })
}

test('身份只在事务内有效，下一个请求不会接着用', async () => {
  assert.equal((await search('hana')).length, 5)
  const { rows } = await db.transaction(async (tx) => {
    await tx.exec('set local role app_reader')
    return tx.query('select id from chunks')
  })
  assert.deepEqual(rows, [])
})

test('应用账号改不了权限表', async () => {
  const grantSelf = asUser(db, 'lin', (tx) => tx.exec(`insert into group_members values ('lin', 'hr')`))
  await assert.rejects(grantSelf, /permission denied/)
})

test('移出 HR 组后，下一次搜索就看不到了', async (t) => {
  t.after(() => db.exec(`insert into group_members values ('hana', 'hr')`))
  await db.exec(`delete from group_members where user_id = 'hana' and group_id = 'hr'`)
  assert.deepEqual(await search('hana'), handbook)
})
