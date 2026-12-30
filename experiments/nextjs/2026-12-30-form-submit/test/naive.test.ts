// 反例的测试：这些断言记录的是错误行为。
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { fill, loseResponse, nextSubmit, says, startApp, submit, submitTwice, values } from './app.ts'

let app: Awaited<ReturnType<typeof startApp>>
before(async () => void (app = await startApp()))
after(() => app?.stop())

test('反例：只有说明太短，三个字段却全被清空', async () => {
  const page = await app.open('/naive')
  await fill(page, '清空', '太短')
  await submit(page)
  await says(page, '请至少写 10 个字')
  assert.deepEqual(await values(page), ['', '', ''])
})

test('反例：响应丢了，整页变成错误页；重新填写后存了两条', async () => {
  const page = await app.open('/naive')
  await fill(page, '重复')
  await nextSubmit(page, loseResponse)
  await submit(page)
  await page.getByText('This page couldn’t load').waitFor()
  assert.equal(await page.getByLabel('标题').count(), 0)

  await page.reload({ waitUntil: 'networkidle' })
  await fill(page, '重复')
  await submit(page)
  await says(page, '已保存')
  assert.equal((await app.saved('重复')).length, 2)
})

test('反例：按钮会禁用，连续触发两次提交仍存了两条', async () => {
  const page = await app.open('/naive')
  await fill(page, '连点')
  await submitTwice(page)
  await says(page, '已保存')
  assert.equal((await app.saved('连点')).length, 2)
})

test('反例：用 defaultValue 填回去，下拉框和等待期间的输入仍会丢', async () => {
  const page = await app.open('/default-value')
  await fill(page, '填回', '太短')
  await nextSubmit(page, async (route) => {
    await page.getByLabel('说明').fill('等待时补充的内容')
    await route.continue()
  })
  await submit(page)
  await says(page, '请至少写 10 个字')
  assert.deepEqual(await values(page), ['填回', '', '太短'])
})
