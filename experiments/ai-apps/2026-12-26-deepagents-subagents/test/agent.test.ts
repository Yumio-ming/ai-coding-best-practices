import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Command, MemorySaver } from '@langchain/langgraph'
import { buildWriter, type Limits } from '../src/agent.ts'
import { PAGE, createFileData, fakeDeps, fetchPage, publish, read, scripted, seen, task, thread, user, write } from './fakes.ts'

const approve = new Command({ resume: { decisions: [{ type: 'approve' }] } })
const reject = new Command({ resume: { decisions: [{ type: 'reject', message: '先别发' }] } })
const build = (model: ReturnType<typeof scripted>, researcherModel: ReturnType<typeof scripted>, limits?: Limits) => {
  const fakes = fakeDeps()
  return { ...fakes, agent: buildWriter({ model, researcherModel, deps: fakes.deps, checkpointer: new MemorySaver(), ...(limits && { limits }) }) }
}

test('完整流程：查资料、写草稿、批准后只发布一次', async () => {
  const model = scripted([task('researcher')], [write('/drafts/a.md')], [publish], '发好了')
  const researcher = scripted([fetchPage], [write('/notes/a.md', '笔记')], '笔记在 /notes/a.md')
  const { agent, published } = build(model, researcher)

  const paused = await agent.invoke(user('写一篇'), thread())
  assert.equal(paused.__interrupt__?.length, 1)
  assert.equal(published.length, 0)
  // 子 agent 写的文件主 agent 能用，网页原文却没有进主 agent 的上下文。
  assert.deepEqual(Object.keys(paused.files ?? {}).sort(), ['/drafts/a.md', '/notes/a.md'])
  for (let i = 0; i < model.callCount; i++) assert.ok(!seen(model, i).includes(PAGE))
  assert.ok(seen(researcher, 1).includes(PAGE))

  await agent.invoke(approve, thread())
  assert.equal(published.length, 1)
})

test('拒绝发布：什么都不发，理由交给模型', async () => {
  const model = scripted([publish], '好的，先不发')
  const { agent, published } = build(model, scripted())
  await agent.invoke(user('发布'), thread())
  await agent.invoke(reject, thread())
  assert.equal(published.length, 0)
  assert.ok(seen(model, 1).includes('先别发'))
})

// 它们没有 publish，但继承了审批规则，所以仍会弹出审批。这里验证：就算有人误点批准，也发不出去。
test('researcher 被网页骗去调用 publish：批准了也发不出去', async () => {
  const researcher = scripted([publish], '办不到')
  const { agent, published } = build(scripted([task('researcher')], '结束'), researcher)
  await agent.invoke(user('查一下'), thread())
  await agent.invoke(approve, thread())
  assert.equal(published.length, 0)
  assert.match(seen(researcher, 1), /publish.*not/i)
})

test('general-purpose 调用 publish：批准了也发不出去', async () => {
  const model = scripted([task('general-purpose')], [publish], '办不到', '结束')
  const { agent, published } = build(model, scripted())
  await agent.invoke(user('查一下'), thread())
  await agent.invoke(approve, thread())
  assert.equal(published.length, 0)
  assert.match(seen(model, 2), /publish.*not/i)
})

test('文件权限：读不到 /internal，也写不到别人的目录', async () => {
  const model = scripted([read('/internal/key.md')], [write('/notes/x.md')], [task('researcher')], '结束')
  const researcher = scripted([read('/internal/key.md')], [write('/drafts/x.md')], '结束')
  const { agent } = build(model, researcher)
  const result = await agent.invoke({ ...user('试试'), files: { '/internal/key.md': createFileData('SECRET') } }, thread())
  assert.deepEqual(Object.keys(result.files ?? {}), ['/internal/key.md'])
  for (const [m, call] of [[model, 1], [model, 2], [researcher, 1], [researcher, 2]] as const) {
    assert.match(seen(m, call), /permission denied/)
    assert.ok(!seen(m, call).includes('SECRET'))
  }
})

test('子 agent 停不下来：到上限就停，下一个任务重新计数', async () => {
  const model = scripted([task('researcher')], [task('researcher')], '结束')
  const researcher = scripted([fetchPage], [fetchPage], [fetchPage], '第二次查到了')
  const { agent, fetchCount } = build(model, researcher, { maxTasks: 5, maxCallsPerTask: 2 })
  await agent.invoke(user('查'), thread())
  assert.equal(fetchCount(), 3)
  assert.match(seen(model, 1), /limit/i)
  assert.match(seen(model, 2), /第二次查到了/)
})

test('一次派出太多任务：只执行上限以内的，同一会话下一轮还能再派', async () => {
  const model = scripted([task('researcher'), task('researcher'), task('researcher')], '第一轮结束', [task('researcher')], '第二轮结束')
  const researcher = scripted('结论', '结论', '第二轮的结论')
  const { agent } = build(model, researcher, { maxTasks: 2, maxCallsPerTask: 5 })
  await agent.invoke(user('查'), thread())
  assert.equal(researcher.callCount, 2)
  await agent.invoke(user('再查'), thread())
  assert.equal(researcher.callCount, 3)
  assert.match(seen(model, 3), /第二轮的结论/)
})

test('主 agent 停不下来：100 步的保险在 25 次模型调用后抛错', async () => {
  const model = scripted(...Array.from({ length: 50 }, () => [write('/drafts/a.md')]))
  const { agent } = build(model, scripted())
  await assert.rejects(agent.invoke(user('写'), thread()), { name: 'GraphRecursionError' })
  assert.equal(model.callCount, 25)
})
