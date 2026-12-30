import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { fill, loseResponse, nextSubmit, offline, says, startApp, submit, submitTwice, values } from './app.ts'

let app: Awaited<ReturnType<typeof startApp>>
before(async () => void (app = await startApp()))
after(() => app?.stop())

test('校验没通过：输入都还在，改好后只存一条', async () => {
  const page = await app.open('/')
  await fill(page, '校验', '太短')
  await submit(page)
  await says(page, '还没有保存')
  assert.deepEqual(await values(page), ['校验', 'bug', '太短'])
  assert.equal(await page.locator('#details-error').textContent(), '请至少写 10 个字')

  await page.getByLabel('说明').fill('现在写够十个字了，可以提交')
  await submit(page)
  await says(page, '已保存')
  assert.equal((await app.saved('校验')).length, 1)
})

test('等待期间继续输入：返回错误后，新输入的内容还在', async () => {
  const page = await app.open('/')
  await fill(page, '等待', '太短')
  await nextSubmit(page, async (route) => {
    await page.getByLabel('说明').fill('等待时补充的内容')
    await route.continue()
  })
  await submit(page)
  await says(page, '还没有保存')
  assert.equal(await page.getByLabel('说明').inputValue(), '等待时补充的内容')
})

for (const [name, fault, savedAfterFault] of [
  ['请求没发出去', offline, 0],
  ['响应丢了', loseResponse, 1],
  ['服务器报 500', (route) => route.fulfill({ status: 500, body: 'error' }), 0],
] as [string, typeof offline, number][]) {
  test(`${name}：输入还在，重试后只有一条`, async () => {
    const page = await app.open('/')
    await fill(page, name)
    await nextSubmit(page, fault)
    await submit(page)
    await says(page, '没有收到结果')
    assert.equal((await values(page))[0], name)
    assert.equal((await app.saved(name)).length, savedAfterFault)

    await submit(page)
    await says(page, '已保存')
    assert.equal((await app.saved(name)).length, 1)
    assert.deepEqual(await values(page), ['', '', ''])
  })
}

test('响应丢了又改了内容：明确告诉用户，不悄悄丢掉修改', async () => {
  const page = await app.open('/')
  await fill(page, '改动', '第一次提交时写的内容')
  await nextSubmit(page, loseResponse)
  await submit(page)
  await says(page, '没有收到结果')

  await page.getByLabel('说明').fill('重试之前又改了一遍内容')
  await submit(page)
  await says(page, '上一次其实已经保存')
  assert.deepEqual(await app.saved('改动'), ['改动 | bug | 第一次提交时写的内容'])
  assert.equal((await values(page))[2], '重试之前又改了一遍内容')

  await submit(page)
  await says(page, '已保存')
  assert.equal((await app.saved('改动')).length, 2)
})

test('连续触发两次提交：只有一条', async () => {
  const page = await app.open('/')
  await fill(page, '连点')
  await submitTwice(page)
  await says(page, '已保存')
  assert.equal((await app.saved('连点')).length, 1)
})

test('存好后再提交相同内容：算新的一条', async () => {
  const page = await app.open('/')
  for (const count of [1, 2]) {
    await fill(page, '相同')
    await submit(page)
    await says(page, '已保存')
    assert.equal((await app.saved('相同')).length, count)
  }
})

test('JavaScript 加载完之前就提交：加载后照常保存，内容不进网址', async () => {
  const page = await app.newPage()
  let release = () => {}
  const loaded = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/*.js*', async (route) => {
    await loaded
    await route.continue()
  })
  await page.goto(app.origin, { waitUntil: 'commit' })
  await fill(page, '抢先')
  await submit(page)
  release()
  await says(page, '已保存')
  assert.equal(new URL(page.url()).search, '')
  assert.equal((await app.saved('抢先')).length, 1)
})

test('每次打开页面，编号都不同', async () => {
  const keys = await Promise.all(
    [1, 2].map(async () => {
      const html = await fetch(app.origin).then((r) => r.text())
      return html.match(/name="requestKey" value="([^"]+)"/)?.[1]
    }),
  )
  assert.ok(keys[0])
  assert.notEqual(keys[0], keys[1])
})
