import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MemorySaver } from '@langchain/langgraph'
import * as pitfalls from '../src/pitfalls.ts'
import { createFileData, fakeDeps, fetchPage, publish, read, scripted, seen, task, thread, user } from './fakes.ts'

const setup = (...steps: Parameters<typeof scripted>) => {
  const model = scripted(...steps)
  const fakes = fakeDeps()
  return { ...fakes, model, args: { model, deps: fakes.deps, checkpointer: new MemorySaver() } }
}

test('反例 1：审批写在 middleware 里，主 agent 会停，general-purpose 不停', async () => {
  const direct = setup([publish])
  const paused = await pitfalls.approvalInMiddleware(direct.args).invoke(user('发'), thread())
  assert.equal(paused.__interrupt__?.length, 1)
  assert.equal(direct.published.length, 0)

  const viaTask = setup([task('general-purpose')], [publish], '发了', '结束')
  const result = await pitfalls.approvalInMiddleware(viaTask.args).invoke(user('发'), thread())
  assert.equal(result.__interrupt__, undefined)
  assert.equal(viaTask.published.length, 1)
})

test('反例 2：子 agent 自己的 interruptOn 替换了主 agent 的，发布没有审批', async () => {
  const { args, published } = setup([task('researcher')], [publish], '发了', '结束')
  await pitfalls.approvalReplaced(args).invoke(user('发'), thread())
  assert.equal(published.length, 1)
})

test('反例 2 的对照：general-purpose 没有自己的 interruptOn，继承后会停下', async () => {
  const { args, published } = setup([task('general-purpose')], [publish])
  const result = await pitfalls.approvalReplaced(args).invoke(user('发'), thread())
  assert.equal(result.__interrupt__?.length, 1)
  assert.equal(published.length, 0)
})

test('反例 3：预先编译的子 agent 不继承审批', async () => {
  const { args, published } = setup([task('researcher')], [publish], '发了', '结束')
  await pitfalls.compiledSubagent(args).invoke(user('发'), thread())
  assert.equal(published.length, 1)
})

test('反例 4：子 agent 自己的 permissions 替换了主 agent 的，读到了 /internal', async () => {
  const { args, model } = setup([read('/internal/key.md')], [task('researcher')], [read('/internal/key.md')], '读到了', '结束')
  const files = { '/internal/key.md': createFileData('SECRET') }
  await pitfalls.permissionsReplaced(args).invoke({ ...user('读'), files }, thread())
  assert.match(seen(model, 1), /permission denied/)
  assert.ok(seen(model, 3).includes('SECRET'))
})

test('反例 5：主 agent 上限 3 次，子 agent 调用了 21 次模型', async () => {
  const { args, model, fetchCount } = setup([task('general-purpose')], ...Array.from({ length: 20 }, () => [fetchPage]), '查完了', '结束')
  await pitfalls.limitOnParentOnly(args).invoke(user('查'), thread())
  assert.equal(fetchCount(), 20)
  assert.equal(model.callCount, 23)
})
