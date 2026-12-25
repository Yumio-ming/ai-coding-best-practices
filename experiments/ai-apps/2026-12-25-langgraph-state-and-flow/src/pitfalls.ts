// 反例，不要照抄。
import { Command, END, START, StateGraph, StateSchema } from '@langchain/langgraph'
import { z } from 'zod'
import type { Deps } from './deps.ts'

const Finding = z.object({ source: z.enum(['docs', 'issues']), text: z.string() })

const NoReducer = new StateSchema({
  question: z.string(),
  findings: z.array(Finding).default(() => []),
})

/** 反例 1：并行节点写同一个字段，却没有 reducer。 */
export function parallelWithoutReducer(deps: Deps) {
  return new StateGraph(NoReducer)
    .addNode('searchDocs', async (s) => ({ findings: await deps.searchDocs(s.question) }))
    .addNode('searchIssues', async (s) => ({ findings: await deps.searchIssues(s.question) }))
    .addEdge(START, 'searchDocs')
    .addEdge(START, 'searchIssues')
    .addEdge('searchDocs', END)
    .addEdge('searchIssues', END)
    .compile()
}

/** 反例 2：为了消除上面的报错改成串行。不报错了，但前一个结果被覆盖。 */
export function sequentialWithoutReducer(deps: Deps) {
  return new StateGraph(NoReducer)
    .addNode('searchDocs', async (s) => ({ findings: await deps.searchDocs(s.question) }))
    .addNode('searchIssues', async (s) => ({ findings: await deps.searchIssues(s.question) }))
    .addEdge(START, 'searchDocs')
    .addEdge('searchDocs', 'searchIssues')
    .addEdge('searchIssues', END)
    .compile()
}

const Flow = new StateSchema({ draft: z.string(), tries: z.number().default(0) })

/** 反例 3：审核节点用 Command 转人工，却还留着一条通往发布的静态边。 */
export function commandPlusStaticEdge(deps: Deps, log: string[]) {
  return new StateGraph(Flow)
    .addNode(
      'review',
      async (s) => {
        const { approved } = await deps.review(s.draft)
        return new Command({ goto: approved ? 'publish' : 'askHuman' })
      },
      { ends: ['publish', 'askHuman'] },
    )
    .addNode('publish', () => {
      log.push('publish')
      return {}
    })
    .addNode('askHuman', () => {
      log.push('askHuman')
      return {}
    })
    .addEdge(START, 'review')
    .addEdge('review', 'publish') // 多余的这一条
    .addEdge('publish', END)
    .addEdge('askHuman', END)
    .compile()
}

/** 反例 4：循环没有自己的上限，只能等 recursionLimit 报错。 */
export function unboundedLoop(deps: Deps) {
  return new StateGraph(Flow)
    .addNode('write', (s) => ({ tries: s.tries + 1 }))
    .addNode('review', async (s) => {
      const { approved } = await deps.review(s.draft)
      return new Command({ goto: approved ? END : 'write' })
    }, { ends: ['write', END] })
    .addEdge(START, 'write')
    .addEdge('write', 'review')
    .compile()
}
