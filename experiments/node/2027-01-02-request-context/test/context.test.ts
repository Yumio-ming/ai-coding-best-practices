import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createContext, currentContext, keepContext, runWithContext } from '../src/context.ts'
import { setup } from './harness.ts'

const a = createContext('req-a', 'a')
const b = createContext('req-b', 'b')

async function* whoAmI(seen: (string | undefined)[]) {
  try {
    while (true) {
      await null
      yield currentContext()?.requestId
    }
  } finally {
    seen.push(currentContext()?.requestId)
  }
}

test('普通生成器跟着读取方走', async () => {
  const seen: (string | undefined)[] = []
  const gen = runWithContext(a, () => whoAmI(seen))
  assert.equal((await gen.next()).value, undefined)
  assert.equal((await runWithContext(b, () => gen.next())).value, 'req-b') // 记到了别人头上
  await gen.return()
  assert.deepEqual(seen, [undefined])
})

test('keepContext：不管谁来读、何时结束，都是创建时的请求', async () => {
  const seen: (string | undefined)[] = []
  const gen = runWithContext(a, () => keepContext(whoAmI(seen)))
  assert.equal((await gen.next()).value, 'req-a')
  assert.equal((await runWithContext(b, () => gen.next())).value, 'req-a')
  await runWithContext(b, () => gen.return!())
  assert.deepEqual(seen, ['req-a'])
  assert.equal(currentContext(), undefined)
})

test('合并查询：日志列出所有相关请求，各自的权限不混，之后仍在自己的请求里', async (t) => {
  const { deps, db, of } = await setup(t)
  const load = (context: typeof a) =>
    runWithContext(context, async () => {
      const doc = await deps.loadDoc({ userId: context.userId, docId: 'private-a' })
      return { doc, after: currentContext()?.requestId }
    })

  assert.deepEqual(await Promise.all([load(a), load(b)]), [
    { doc: 'a 的 private-a', after: 'req-a' },
    { doc: null, after: 'req-b' },
  ])
  assert.equal(db.queries.length, 1)
  assert.deepEqual(of('docs_query'), [
    { event: 'docs_query', requestId: undefined, count: 2, requestIds: ['req-a', 'req-b'] },
  ])
})

test('在请求之外调用模型：不报错，但留下可以报警的日志', async (t) => {
  const { deps, of } = await setup(t)
  await deps.ai.ask('nightly', '[job] 你好')
  assert.equal(of('usage_without_request').length, 1)
})
