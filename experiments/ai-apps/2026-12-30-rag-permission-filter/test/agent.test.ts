import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { PGlite } from '@electric-sql/pglite'
import { ToolMessage } from 'langchain'
import { buildAssistant } from '../src/agent.ts'
import { embed, openDb, searching } from './fakes.ts'

let db: PGlite
before(async () => {
  db = await openDb()
})
after(() => db.close())

/** 返回工具交给模型的内容。 */
async function toolOutput(userId: string, args: Record<string, unknown>) {
  const agent = buildAssistant(searching(args), db, embed)
  const state = await agent.invoke({ messages: '薪资怎么定？' }, { context: { userId } })
  return state.messages.find((message) => ToolMessage.isInstance(message))?.text ?? ''
}

test('工具按登录用户搜索', async () => {
  assert.match(await toolOutput('lin', { query: '薪资' }), /调薪规则第 1 条/)
  assert.match(await toolOutput('hana', { query: '薪资' }), /的月薪/)
})

test('模型自己加上 userId 也换不了身份', async () => {
  const output = await toolOutput('lin', { query: '薪资', userId: 'hana' })
  assert.match(output, /调薪规则/)
  assert.doesNotMatch(output, /月薪/)
})

test('没有结果时，不透露是否存在看不到的文档', async () => {
  assert.equal(await toolOutput('nobody', { query: '薪资' }), '没有找到相关内容。')
})

test('服务端忘了传身份就直接报错，不会当成匿名继续', async () => {
  const agent = buildAssistant(searching({ query: '薪资' }), db, embed)
  await assert.rejects(agent.invoke({ messages: '薪资怎么定？' }, { context: {} as { userId: string } }))
})
