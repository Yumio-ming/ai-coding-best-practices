import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { startApp } from './app.ts'
import { fakeDb } from './fake-db.ts'

const SECRET = 'test-secret'
let db: Awaited<ReturnType<typeof fakeDb>>
let app: Awaited<ReturnType<typeof startApp>>
let other: typeof app // 同一份构建的第二个实例

before(async () => {
  db = await fakeDb()
  db.set('for-form', '只用来取表单编号')
  const env = { DB_URL: db.url, WEBHOOK_SECRET: SECRET }
  ;[app, other] = await Promise.all([startApp(env), startApp(env)])
})
after(async () => {
  await Promise.all([app?.stop(), other?.stop()])
  db?.close()
})

/** 新建一个名为“旧”的商品，并让详情页和列表页都进入缓存。 */
async function cached(id: string) {
  db.set(id, '旧')
  await notify(id) // 列表可能已被前面的测试缓存，先清掉
  assert.deepEqual(await seen(id), { detail: '旧', list: '旧' })
}
const seen = async (id: string) => ({ detail: await app.detail(id), list: await app.list(id) })
const notify = (id: string, secret = SECRET, path = '/api/webhook') =>
  fetch(app.origin + path, {
    method: 'POST',
    headers: { 'x-webhook-secret': secret },
    body: JSON.stringify({ id }),
  }).then((r) => r.status)

async function until(check: () => Promise<boolean>) {
  for (let i = 0; i < 50; i++) {
    if (await check()) return
    await sleep(50)
  }
  assert.fail('等待超时')
}

test('缓存有效：打开 5 次只读一次数据库', async () => {
  await cached('hit')
  for (let i = 0; i < 4; i++) await app.detail('hit')
  assert.equal(db.reads('/products/hit'), 1)
})

test('推荐写法：保存的响应就带回新名称，详情和列表随即更新', async () => {
  await cached('good')
  assert.equal(await app.submit('rename', 'good', '新'), '新')
  assert.deepEqual(await seen('good'), { detail: '新', list: '新' })
})

test('推荐写法：只让相关商品失效，其他详情页继续用缓存', async () => {
  await cached('neighbor')
  await cached('target')
  const before = db.reads('/products/neighbor')
  await app.submit('rename', 'target', '新')
  await app.detail('neighbor')
  assert.equal(db.reads('/products/neighbor'), before)
})

test('推荐写法：webhook 通知后，下一次读取就是新的', async () => {
  await cached('hook')
  db.set('hook', '新') // 别的系统直接改了数据库
  assert.deepEqual(await seen('hook'), { detail: '旧', list: '旧' })
  assert.equal(await notify('hook'), 204)
  assert.deepEqual(await seen('hook'), { detail: '新', list: '新' })
})

test('推荐写法：webhook 密钥不对时拒绝，缓存不变', async () => {
  await cached('locked')
  db.set('locked', '新')
  assert.equal(await notify('locked', 'wrong'), 401)
  assert.equal(await app.detail('locked'), '旧')
})

test('失效前开始的慢读取，不会把旧值留在缓存里', async () => {
  db.set('slow', '旧')
  const gate = db.hold('GET /products/slow')
  const slow = app.detail('slow')
  await gate.reached // 已经读到旧值，还没返回
  db.set('slow', '新')
  await notify('slow')
  gate.release()
  assert.equal(await slow, '旧')
  assert.equal(await app.detail('slow'), '新')
})

test('反例 1：忘了失效，页面一直是旧的', async () => {
  await cached('forgotten')
  assert.equal(await app.submit('renameForgotten', 'forgotten', '新'), undefined)
  await app.detail('forgotten')
  await sleep(300)
  assert.equal(db.get('forgotten'), '新')
  assert.deepEqual(await seen('forgotten'), { detail: '旧', list: '旧' })
})

test("反例 2：'max' 让保存的人先看到旧名称，再打开一次才更新", async () => {
  await cached('stale')
  assert.equal(await app.submit('renameStale', 'stale', '新'), undefined) // 响应没有带回页面
  assert.equal(db.get('stale'), '新')
  assert.deepEqual(await seen('stale'), { detail: '旧', list: '旧' })
  await until(async () => (await app.detail('stale')) === '新')
})

test('反例 3：只让详情失效，列表仍是旧的', async () => {
  await cached('partial')
  await app.submit('renameDetailOnly', 'partial', '新')
  await app.list('partial')
  await sleep(300)
  assert.deepEqual(await seen('partial'), { detail: '新', list: '旧' })
})

test('反例 4：在 Route Handler 里用 updateTag，运行时才报错', async () => {
  assert.equal(await notify('any', SECRET, '/api/webhook-broken'), 500)
  assert.match(app.output(), /updateTag can only be called from within a Server Action/)
})

test('边界：默认配置下，另一个实例不知道缓存已失效', async () => {
  await cached('shared')
  assert.equal(await other.detail('shared'), '旧')
  await app.submit('rename', 'shared', '新')
  assert.equal(await app.detail('shared'), '新')
  await other.detail('shared')
  await sleep(300)
  assert.equal(await other.detail('shared'), '旧')
})
